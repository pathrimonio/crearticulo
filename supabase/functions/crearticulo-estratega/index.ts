// Agente Estratega de marca (HU02 y HU05). Lo lanza el coordinador con la
// clave de servicio y un paso_id; propone una versión nueva de la marca.
import {
  construirEntradaEstratega,
  ErrorDeAgente,
  NegocioEntrada,
  proponerMarca,
  versionSiguiente,
  type Marca,
} from '@crearticulo/agents';
import { aplicarEvento } from '../_shared/coordinacion.ts';
import { esLlamadaInterna, supabaseServicio } from '../_shared/clientes.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { costosDelPaso } from '../_shared/costos.ts';
import { clienteModelo, modeloElegido } from '../_shared/modelo.ts';

/**
 * Prueba de conexión con Gemini: un negocio inventado, una propuesta de marca
 * y nada guardado en la base. Solo responde a la clave de servicio, así que
 * se lanza desde el panel de Supabase (Edge Functions → Test, rol service_role)
 * con el cuerpo {"prueba": true}.
 */
const NEGOCIO_DE_PRUEBA = {
  nombre: 'Panadería de prueba',
  frase: 'Pan de masa madre horneado cada mañana',
  rubro: 'Panadería',
  moneda: 'PEN',
  redes_sociales: {},
};
const PRODUCTOS_DE_PRUEBA = [
  { nombre: 'Pan de masa madre', precio: 12 },
  { nombre: 'Croissant de mantequilla', precio: 5 },
  { nombre: 'Galletas de avena', precio: 8 },
];

async function probarModelo(): Promise<Response> {
  const inicio = Date.now();
  try {
    const entrada = construirEntradaEstratega(NegocioEntrada.parse(NEGOCIO_DE_PRUEBA), PRODUCTOS_DE_PRUEBA, []);
    const { propuesta, llamadas } = await proponerMarca(entrada, clienteModelo('MODELO_MARCA'));
    return json({
      ok: true,
      modelo: modeloElegido('MODELO_MARCA'),
      llamadas,
      milisegundos: Date.now() - inicio,
      colores: propuesta.paleta.length,
      tono_voz: propuesta.tono_voz,
    });
  } catch (e) {
    return json({
      ok: false,
      modelo: modeloElegido('MODELO_MARCA'),
      error: e instanceof Error ? e.message : String(e),
    }, 502);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!esLlamadaInterna(req)) return error('Solo el coordinador puede llamar a este agente', 403);

  const cuerpo = await req.json().catch(() => ({})) as { paso_id?: string; prueba?: boolean };
  if (cuerpo.prueba === true) return probarModelo();
  const pasoId = cuerpo.paso_id;
  if (!pasoId) return error('Falta paso_id');

  const db = supabaseServicio();
  const { data: paso, error: errorPaso } = await db
    .from('pasos_agente')
    .select('id, ejecucion_id, agente, estado, intentos, max_intentos, ejecuciones(negocio_id)')
    .eq('id', pasoId)
    .single();
  if (errorPaso || !paso) return error('No encontré el paso', 404);
  if (paso.agente !== 'estratega') return error('Este paso no es del Estratega');
  if (paso.estado !== 'en_cola') return json({ ok: true, ignorado: `el paso está ${paso.estado}` });

  const negocioId = (paso.ejecuciones as unknown as { negocio_id: string }).negocio_id;
  const intentos = paso.intentos + 1;

  // Tomar el paso solo si sigue en cola, para que dos llamadas no lo hagan a la vez.
  const { data: tomado } = await db
    .from('pasos_agente')
    .update({ estado: 'trabajando', intentos, iniciado_at: new Date().toISOString(), error: null })
    .eq('id', pasoId)
    .eq('estado', 'en_cola')
    .select('id');
  if (!tomado || tomado.length === 0) return json({ ok: true, ignorado: 'otro proceso tomó el paso' });

  try {
    const [{ data: negocio, error: e1 }, { data: productos, error: e2 }, { data: marcas, error: e3 }] = await Promise.all([
      db.from('negocios').select('*').eq('id', negocioId).single(),
      db.from('productos').select('tipo, nombre, precio').eq('negocio_id', negocioId).eq('estado', 'activo').order('orden'),
      db.from('marcas').select('*').eq('negocio_id', negocioId),
    ]);
    if (e1 || e2 || e3) throw e1 ?? e2 ?? e3;

    const entrada = construirEntradaEstratega(
      NegocioEntrada.parse({ ...negocio, publico: negocio.publico ?? undefined, branding_previo: negocio.branding_previo ?? undefined }),
      (productos ?? []).map((p) => ({ tipo: p.tipo, nombre: p.nombre, precio: p.precio === null ? null : Number(p.precio) })),
      (marcas ?? []) as Marca[],
    );
    const { propuesta, llamadas } = await proponerMarca(
      entrada,
      clienteModelo('MODELO_MARCA', costosDelPaso(db, { id: pasoId, negocio_id: negocioId }, 'estratega')),
    );

    const { data: marca, error: e4 } = await db
      .from('marcas')
      .insert({ negocio_id: negocioId, version: versionSiguiente(marcas ?? []), ...propuesta, estado: 'propuesta', origen: 'agente' })
      .select('id, version')
      .single();
    if (e4) throw e4;

    await db.from('pasos_agente').update({
      estado: 'listo',
      salida: { marca_id: marca.id, version: marca.version, llamadas },
      terminado_at: new Date().toISOString(),
    }).eq('id', pasoId);

    await aplicarEvento(db, negocioId, { tipo: 'paso_listo', agente: 'estratega' });
    return json({ ok: true, marca_id: marca.id, version: marca.version });
  } catch (e) {
    const mensaje = e instanceof ErrorDeAgente ? e.message : 'No se pudo generar la marca';
    console.error('Estratega falló', e);
    await db.from('pasos_agente').update({
      estado: 'fallo',
      error: mensaje,
      salida: e instanceof ErrorDeAgente ? { codigo: e.codigo, detalle: e.detalle } : null,
      terminado_at: new Date().toISOString(),
    }).eq('id', pasoId);
    await aplicarEvento(db, negocioId, {
      tipo: 'paso_fallo', agente: 'estratega', intentos, max_intentos: paso.max_intentos, error: mensaje,
    }).catch((err) => console.error('No se pudo registrar el fallo en el coordinador', err));
    return json({ ok: false, error: mensaje }, 500);
  }
});
