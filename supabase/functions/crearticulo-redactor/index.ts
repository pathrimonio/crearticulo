// Redactor de fichas (N1, US-CRE-11). El coordinador lanza un paso por cada
// producto o servicio. Escribe su ficha en el tono de la marca aprobada, con
// la sección y los tags del Taxónomo, y marca lo que el dueño debe confirmar.
import { construirEntradaRedactor, escribirFicha, investigacionDelPaso } from '@crearticulo/agents';
import { esLlamadaInterna, supabaseServicio } from '../_shared/clientes.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { costosDelPaso } from '../_shared/costos.ts';
import { clienteDelModelo, modeloDeFichas, modeloElegido, nivelDe } from '../_shared/modelo.ts';
import { fallarPaso, terminarPaso, tomarPaso } from '../_shared/pasos.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!esLlamadaInterna(req)) return error('Solo el coordinador puede llamar a este agente', 403);

  const cuerpo = await req.json().catch(() => ({})) as { paso_id?: string };
  if (!cuerpo.paso_id) return error('Falta paso_id');

  const db = supabaseServicio();
  const toma = await tomarPaso(db, cuerpo.paso_id, 'redactor');
  if ('respuesta' in toma) return toma.respuesta;
  const { paso } = toma;
  if (!paso.producto_id) return fallarPaso(db, paso, 'redactor', new Error('paso sin producto'), 'El paso no indica el producto');
  const productoId = paso.producto_id;

  try {
    const [
      { data: negocio, error: e1 },
      { data: producto, error: e2 },
      { data: marca, error: e3 },
      { data: taxonomo, error: e4 },
      { data: tags, error: e5 },
      { data: fichas, error: e6 },
      { data: busqueda, error: e8 },
      { data: propio, error: e9 },
    ] = await Promise.all([
      db.from('negocios').select('nombre, rubro, moneda, publico, nivel_detalle').eq('id', paso.negocio_id).single(),
      db.from('productos').select('tipo, nombre, precio, notas_dueno, es_comercial, marca_modelo').eq('id', productoId).single(),
      db.from('marcas').select('tono_voz, estilo').eq('negocio_id', paso.negocio_id).eq('estado', 'aprobada')
        .order('version', { ascending: false }).limit(1).single(),
      db.from('pasos_agente').select('salida').eq('ejecucion_id', paso.ejecucion_id).eq('agente', 'taxonomo')
        .eq('estado', 'listo').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      db.from('producto_tags').select('tags(nombre)').eq('producto_id', productoId),
      db.from('fichas').select('version').eq('producto_id', productoId),
      // Lo que encontró el Buscador, si el producto es de marca comercial (US-CRE-21).
      db.from('pasos_agente').select('salida').eq('ejecucion_id', paso.ejecucion_id).eq('agente', 'buscador')
        .eq('producto_id', productoId).eq('estado', 'listo').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      // La sección que eligió el dueño para un producto que agregó después.
      db.from('pasos_agente').select('entrada').eq('id', paso.id).single(),
    ]);
    if (e1 || e2 || e3 || e4 || e5 || e6 || e8 || e9) throw e1 ?? e2 ?? e3 ?? e4 ?? e5 ?? e6 ?? e8 ?? e9;

    const elegida = (propio?.entrada as { categoria_id?: unknown } | null)?.categoria_id;
    const categoriaId = (taxonomo?.salida as { asignaciones?: Record<string, string> } | null)?.asignaciones?.[productoId]
      ?? (typeof elegida === 'string' ? elegida : null);
    let seccion: string | null = null;
    if (categoriaId) {
      const { data: categoria } = await db.from('categorias').select('nombre, padre:padre_id(nombre)').eq('id', categoriaId).maybeSingle();
      const padre = (categoria?.padre as unknown as { nombre: string } | null)?.nombre;
      seccion = categoria ? (padre ? `${padre} > ${categoria.nombre}` : categoria.nombre) : null;
    }

    const entrada = construirEntradaRedactor({
      negocio: { nombre: negocio.nombre, rubro: negocio.rubro, moneda: negocio.moneda, publico: negocio.publico },
      marca,
      producto: { ...producto, precio: producto.precio === null ? null : Number(producto.precio) },
      seccion,
      tags: (tags ?? []).map((t) => (t.tags as unknown as { nombre: string }).nombre),
      investigacion: investigacionDelPaso(busqueda?.salida),
    });
    // El nivel de detalle que eligió el dueño decide el modelo. Si la clave no
    // tiene ese modelo, la ficha se escribe con el de siempre.
    const nivel = nivelDe(negocio.nivel_detalle);
    let modelo = modeloDeFichas(nivel);
    const anotar = costosDelPaso(db, paso, 'redactor');
    let resultado;
    try {
      resultado = await escribirFicha(entrada, clienteDelModelo(modelo, anotar));
    } catch (e) {
      const deSiempre = modeloElegido('MODELO_MARCA');
      if (modelo === deSiempre || !/Gemini respondió (400|403|404)/.test(String((e as Error)?.message))) throw e;
      modelo = deSiempre;
      resultado = await escribirFicha(entrada, clienteDelModelo(modelo, anotar));
    }
    const { ficha, llamadas } = resultado;

    const version = (fichas ?? []).reduce((max, f) => Math.max(max, f.version), 0) + 1;
    const { data: guardada, error: e7 } = await db.from('fichas').insert({
      producto_id: productoId, version, categoria_id: categoriaId, origen: 'agente', ...ficha,
    }).select('id, version').single();
    if (e7) throw e7;

    await terminarPaso(db, paso, 'redactor', { ficha_id: guardada.id, version: guardada.version, llamadas, nivel, modelo });
    return json({ ok: true, ficha_id: guardada.id, version: guardada.version });
  } catch (e) {
    return fallarPaso(db, paso, 'redactor', e, 'No se pudo escribir la ficha');
  }
});
