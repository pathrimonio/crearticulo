// Inspiración de internet para el editor de flyers. Con el rubro del negocio
// busca en Tavily los flyers mejor posicionados (los primeros resultados) y
// Gemini, con la clave gratuita, lee solo su estructura. Devuelve recetas y el
// dominio de cada fuente: nunca sus imágenes, textos ni logos, y no se guardan.
// Las recetas quedan guardadas por rubro 30 días: el segundo negocio del rubro
// las ve sin costo. Sin buscar (buscar: false) solo responde con lo guardado.
import {
  buscarEnTavily,
  claveDeRubro,
  consultaDeInspiracion,
  COSTO_DE_INSPIRACION_USD,
  costoDeTavily,
  descargarImagen,
  estructuraDeReceta,
  imagenesParaInspiracion,
  type InspiracionWeb,
  inspiracionVigente,
  leerInspiraciones,
  leerReferencia,
  PedidoDeInspiracion,
  quedanInspiraciones,
  TOPE_DE_INSPIRACIONES_POR_DIA,
} from '@crearticulo/agents';
import { supabaseDelUsuario, supabaseServicio } from '../_shared/clientes.ts';
import { anotadorDeCostos, registrarCosto } from '../_shared/costos.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { clienteModelo } from '../_shared/modelo.ts';

const AGENTE = 'inspiracion';

function base64(bytes: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const usuario = supabaseDelUsuario(req);
  const { data: sesion } = await usuario.auth.getUser();
  if (!sesion?.user) return error('Inicia sesión para continuar', 401);

  const pedido = PedidoDeInspiracion.safeParse(await req.json().catch(() => ({})));
  if (!pedido.success) return error('El pedido no es válido');
  const { negocio_id: negocioId, buscar } = pedido.data;

  // RLS: solo el dueño ve su negocio.
  const { data: negocio } = await usuario.from('negocios').select('id, rubro').eq('id', negocioId).maybeSingle();
  if (!negocio) return error('No encontramos tu negocio', 403);
  const rubro = claveDeRubro(negocio.rubro ?? '');
  if (!rubro) return json({ inspiraciones: [], guardadas: false, costo_usd: 0, restantes: 0 });

  const db = supabaseServicio();
  const { data: guardado } = await db.from('inspiraciones_web').select('inspiraciones, created_at').eq('rubro_clave', rubro).maybeSingle();
  const inicioDelDia = new Date();
  inicioDelDia.setUTCHours(0, 0, 0, 0);
  const { count: hechasHoy } = await db.from('costos_api').select('id', { count: 'exact', head: true })
    .eq('negocio_id', negocioId).eq('agente', AGENTE).eq('servicio', 'tavily').gte('created_at', inicioDelDia.toISOString());
  const restantes = quedanInspiraciones(hechasHoy ?? 0);

  if (guardado && inspiracionVigente(guardado.created_at)) {
    const inspiraciones = leerInspiraciones(guardado.inspiraciones);
    if (inspiraciones.length > 0) return json({ inspiraciones, guardadas: true, costo_usd: 0, restantes });
  }
  if (!buscar) return json({ inspiraciones: [], guardadas: false, costo_usd: COSTO_DE_INSPIRACION_USD, restantes });

  const clave = Deno.env.get('TAVILY_API_KEY')?.trim();
  if (!clave) return error('La búsqueda en internet no está configurada.', 503);
  if (restantes === 0) {
    return error(`Ya buscaste ${TOPE_DE_INSPIRACIONES_POR_DIA} veces hoy. Vuelve a intentarlo mañana.`, 429);
  }

  const consulta = consultaDeInspiracion(negocio.rubro);
  let encontrado: Awaited<ReturnType<typeof buscarEnTavily>>;
  try {
    encontrado = await buscarEnTavily(consulta, { clave });
  } catch (e) {
    return error(`El buscador web no respondió (${(e as Error).message}). Intenta de nuevo.`, 502);
  }
  await registrarCosto(db, {
    negocio_id: negocioId, agente: AGENTE, servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic',
    creditos: encontrado.creditos, costo_usd: costoDeTavily(encontrado.creditos),
  });

  // Gemini (clave gratuita) lee la estructura de cada flyer. La imagen no se guarda.
  const anotar = anotadorDeCostos(db, { negocio_id: negocioId, agente: AGENTE });
  const lecturas = await Promise.allSettled(imagenesParaInspiracion(encontrado.imagenes).map(async (imagen): Promise<InspiracionWeb> => {
    const { bytes, mime } = await descargarImagen(imagen.imagen_url);
    const { receta } = await leerReferencia(clienteModelo('MODELO_MARCA', anotar), { mime, base64: base64(bytes) });
    return { receta: estructuraDeReceta(receta), dominio: imagen.dominio, posicion: imagen.posicion };
  }));
  const inspiraciones = leerInspiraciones(lecturas.flatMap((l) => (l.status === 'fulfilled' ? [l.value] : [])));
  lecturas.forEach((l) => l.status === 'rejected' && console.error('inspiracion', l.reason));

  if (inspiraciones.length > 0) {
    const { error: e } = await db.from('inspiraciones_web').upsert({ rubro_clave: rubro, consulta, inspiraciones, created_at: new Date().toISOString() });
    if (e) console.error('inspiracion: no se guardó', e);
  }
  return json({ inspiraciones, guardadas: false, costo_usd: costoDeTavily(encontrado.creditos), restantes: restantes - 1 });
});
