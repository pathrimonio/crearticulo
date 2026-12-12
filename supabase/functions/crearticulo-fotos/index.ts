// Fotos para productos guardados sin imagen. Lo llama la web del dueño con su
// sesión desde la pantalla de imágenes. Dos caminos:
//  - buscar: fotos en internet con Tavily (como el Buscador), para elegir una.
//  - usar / foto_lista / usar_escena: la foto elegida en internet, la que el
//    dueño subió o la que creó con IA se usa para la imagen de catálogo con
//    los colores y el diseño de su marca.
//  - buscar_para_nuevo / adoptar_encontrada / adoptar_escena: la foto que se
//    pide al agregar un producto. Se busca con el nombre y lo que contó el
//    dueño antes de guardarlo, y la elegida queda como su foto antes de que el
//    Coordinador lo reciba, así el Diseñador la usa desde el principio.
// Tope de búsquedas por producto; cada una queda anotada en costos_api, con
// cuántas fotos trajo (las que no trajeron ninguna no se descuentan).
import {
  buscarEnTavily,
  busquedasDisponibles,
  busquedasParaNuevosDeHoy,
  consultaParaProductoNuevo,
  FOTOS_PARA_NUEVO,
  type FotoParaNuevo,
  composicionOriginal,
  consultaDeFotos,
  COMENTARIO_DE_FOTO_NUEVA,
  costoDeTavily,
  descargarImagen,
  describirErrores,
  fotosParaProponer,
  PedidoDeFotos,
  queHacerConFotoNueva,
  type ResultadoDeFoto,
} from '@crearticulo/agents';
import { aplicarEvento, ultimaEjecucion } from '../_shared/coordinacion.ts';
import { supabaseDelUsuario, supabaseServicio } from '../_shared/clientes.ts';
import { registrarCosto } from '../_shared/costos.ts';
import { CORS, error, json } from '../_shared/http.ts';

const BUCKET = 'crearticulo-fotos';
const PLANTILLA = 'catalogo-producto';
const AGENTE = 'fotos';

type Db = ReturnType<typeof supabaseServicio>;

/** Deja de usar las imágenes creadas con IA que el producto tenía como foto. */
async function soltarFotosConIa(db: Db, productoId: string, salvo?: string): Promise<void> {
  let consulta = db.from('fotos').update({ aprobada: false })
    .eq('producto_id', productoId).eq('tipo', 'ilustrativa').eq('procedencia', 'ia').eq('aprobada', true);
  if (salvo) consulta = consulta.neq('id', salvo);
  const { error: e } = await consulta;
  if (e) throw e;
}

/** Deja de usar la foto de internet que el producto tenía en uso. */
async function soltarFotosDeInternet(db: Db, productoId: string): Promise<void> {
  const { data: enUso, error: e } = await db.from('imagenes_encontradas').update({ estado: 'propuesta' })
    .eq('producto_id', productoId).eq('estado', 'aprobada').select('foto_id');
  if (e) throw e;
  const fotos = (enUso ?? []).map((a) => a.foto_id).filter((id): id is string => Boolean(id));
  if (fotos.length > 0) await db.from('fotos').update({ aprobada: false }).in('id', fotos);
}

async function busquedasAnotadas(db: Db, productoId: string): Promise<{ imagenes: number | null }[]> {
  const { data, error: e } = await db.from('costos_api').select('imagenes')
    .eq('producto_id', productoId).eq('agente', AGENTE).eq('servicio', 'tavily');
  if (e) throw e;
  return data ?? [];
}

/** Busca fotos del producto en internet y las deja como propuestas para que el dueño elija. */
async function buscar(db: Db, negocioId: string, productoId: string, escrita?: string): Promise<Response> {
  const clave = Deno.env.get('TAVILY_API_KEY')?.trim();
  if (!clave) return error('La búsqueda en internet no está configurada. Sube una foto tuya.', 503);

  const [{ data: negocio, error: e1 }, { data: producto, error: e2 }] = await Promise.all([
    db.from('negocios').select('rubro').eq('id', negocioId).single(),
    db.from('productos').select('id, nombre, es_comercial, marca_modelo').eq('id', productoId).eq('negocio_id', negocioId).maybeSingle(),
  ]);
  if (e1 || e2) throw e1 ?? e2;
  if (!producto) return error('No encontré ese producto', 404);

  const anotadas = await busquedasAnotadas(db, productoId);
  if (busquedasDisponibles(anotadas).restantes === 0) {
    return error('Ya buscaste 3 veces fotos de este producto. Elige una de las encontradas o sube la tuya.', 429);
  }

  const consulta = consultaDeFotos(producto, negocio.rubro, escrita);
  let encontrado: Awaited<ReturnType<typeof buscarEnTavily>>;
  try {
    encontrado = await buscarEnTavily(consulta, { clave });
  } catch (e) {
    return error(`El buscador web no respondió (${(e as Error).message}). Intenta de nuevo o sube tu foto.`, 502);
  }

  const propuestas = fotosParaProponer(encontrado, producto.marca_modelo);
  // Se anota siempre; con imagenes = 0 no se descuenta de las búsquedas del dueño.
  await registrarCosto(db, {
    negocio_id: negocioId, producto_id: productoId, agente: AGENTE,
    servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic', imagenes: propuestas.length,
    creditos: encontrado.creditos, costo_usd: costoDeTavily(encontrado.creditos),
  });
  if (propuestas.length > 0) {
    const { error: e3 } = await db.from('imagenes_encontradas').upsert(
      propuestas.map((c) => ({ ...c, negocio_id: negocioId, producto_id: productoId, paso_id: null })),
      { onConflict: 'producto_id,imagen_url', ignoreDuplicates: true },
    );
    if (e3) throw e3;
  }
  const { restantes } = busquedasDisponibles([...anotadas, { imagenes: propuestas.length }]);
  console.log('crearticulo-fotos buscar', JSON.stringify({
    producto_id: productoId, con_pagina: encontrado.imagenes.length, sueltas: encontrado.sueltas.length,
    paginas: encontrado.paginas.length, propuestas: propuestas.length,
  }));
  return json({ encontradas: propuestas.length, consulta, restantes, descontada: propuestas.length > 0 });
}

/** Desde el inicio del día (hora de Lima) se cuentan las búsquedas para productos nuevos. */
function inicioDelDia(): string {
  const lima = new Date(Date.now() - 5 * 60 * 60 * 1000);
  lima.setUTCHours(0, 0, 0, 0);
  return new Date(lima.getTime() + 5 * 60 * 60 * 1000).toISOString();
}

/**
 * Fotos para un producto que el dueño todavía está escribiendo. No guarda nada:
 * devuelve las opciones para que elija una en el mismo formulario. Se anota el
 * costo sin producto y hay un tope por día para el negocio.
 */
async function buscarParaNuevo(
  db: Db,
  negocioId: string,
  pedido: { nombre: string; notas?: string; consulta?: string },
): Promise<Response> {
  const clave = Deno.env.get('TAVILY_API_KEY')?.trim();
  if (!clave) return error('La búsqueda en internet no está configurada. Sube una foto tuya.', 503);

  const [{ data: negocio, error: e1 }, { count: hechas, error: e2 }] = await Promise.all([
    db.from('negocios').select('rubro').eq('id', negocioId).single(),
    db.from('costos_api').select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId).eq('agente', AGENTE).eq('servicio', 'tavily').is('producto_id', null)
      .gte('created_at', inicioDelDia()),
  ]);
  if (e1 || e2) throw e1 ?? e2;
  if (busquedasParaNuevosDeHoy(hechas ?? 0) === 0) {
    return error('Hoy ya buscaste muchas fotos. Sube una foto tuya o créala con IA.', 429);
  }

  const consulta = consultaParaProductoNuevo(pedido.nombre, pedido.notas, negocio.rubro, pedido.consulta);
  let encontrado: Awaited<ReturnType<typeof buscarEnTavily>>;
  try {
    encontrado = await buscarEnTavily(consulta, { clave });
  } catch (e) {
    return error(`El buscador web no respondió (${(e as Error).message}). Intenta de nuevo o sube tu foto.`, 502);
  }
  const fotos: FotoParaNuevo[] = fotosParaProponer(encontrado, null)
    .filter((c) => c.imagen_url.startsWith('https://'))
    .slice(0, FOTOS_PARA_NUEVO)
    .map((c) => ({ imagen_url: c.imagen_url, pagina_url: c.pagina_url, pagina_titulo: c.pagina_titulo, dominio: c.dominio, de_la_marca: c.de_la_marca }));
  await registrarCosto(db, {
    negocio_id: negocioId, producto_id: null, agente: AGENTE,
    servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic', imagenes: fotos.length,
    creditos: encontrado.creditos, costo_usd: costoDeTavily(encontrado.creditos),
  });
  console.log('crearticulo-fotos buscar_para_nuevo', JSON.stringify({ negocio_id: negocioId, propuestas: fotos.length }));
  return json({ fotos, consulta, restantes: busquedasParaNuevosDeHoy((hechas ?? 0) + 1) });
}

/** El producto recién agregado, todavía sin ficha: solo a ese se le pone la foto del formulario. */
async function productoRecienAgregado(db: Db, negocioId: string, productoId: string): Promise<boolean> {
  const [{ data: producto, error: e1 }, { count: fichas, error: e2 }] = await Promise.all([
    db.from('productos').select('id').eq('id', productoId).eq('negocio_id', negocioId).maybeSingle(),
    db.from('fichas').select('id', { count: 'exact', head: true }).eq('producto_id', productoId),
  ]);
  if (e1 || e2) throw e1 ?? e2;
  return Boolean(producto) && (fichas ?? 0) === 0;
}

/**
 * La foto de internet que el dueño eligió en el formulario: se copia al bucket
 * y queda como foto del producto, antes de que el Coordinador lo reciba.
 */
async function adoptarEncontrada(
  db: Db,
  usuario: ReturnType<typeof supabaseDelUsuario>,
  negocioId: string,
  productoId: string,
  elegida: FotoParaNuevo,
): Promise<Response> {
  if (!(await productoRecienAgregado(db, negocioId, productoId))) return error('Esa foto solo se puede poner al agregar el producto', 409);
  let descarga: Awaited<ReturnType<typeof descargarImagen>>;
  try {
    descarga = await descargarImagen(elegida.imagen_url);
  } catch (e) {
    return error(`No pudimos traer esa foto (${(e as Error).message}). Elige otra desde Imágenes.`, 422);
  }
  const ruta = `${negocioId}/${productoId}/internet-${crypto.randomUUID()}.${descarga.extension}`;
  const subida = await db.storage.from(BUCKET).upload(ruta, descarga.bytes, { contentType: descarga.mime });
  if (subida.error) throw subida.error;
  const { data: foto, error: e1 } = await db.from('fotos').insert({
    producto_id: productoId, tipo: 'ilustrativa', ruta, procedencia: 'internet', aprobada: true,
  }).select('id').single();
  if (e1) throw e1;
  const { data: imagen, error: e2 } = await db.from('imagenes_encontradas').upsert({
    negocio_id: negocioId, producto_id: productoId, paso_id: null, imagen_url: elegida.imagen_url,
    pagina_url: elegida.pagina_url, pagina_titulo: elegida.pagina_titulo, dominio: elegida.dominio,
    origen: 'buscador_web', de_la_marca: elegida.de_la_marca, estado: 'aprobada', foto_id: foto.id,
  }, { onConflict: 'producto_id,imagen_url' }).select('id').single();
  if (e2) throw e2;
  const { error: e3 } = await usuario.from('aprobaciones').insert({
    negocio_id: negocioId, entidad: 'imagen_encontrada', entidad_id: imagen.id, decision: 'aprobada',
  });
  if (e3) throw e3;
  return json({ foto_id: foto.id });
}

/** La imagen creada con IA en el formulario queda como foto del producto recién agregado. */
async function adoptarEscena(db: Db, negocioId: string, escenaId: string): Promise<Response> {
  const { data: escena, error: e0 } = await db.from('escenas').select('id, producto_id, estado, ruta')
    .eq('id', escenaId).eq('negocio_id', negocioId).maybeSingle();
  if (e0) throw e0;
  if (!escena) return error('No encontré esa imagen', 404);
  if (escena.estado !== 'lista' || !escena.ruta) return error('Esa imagen todavía no está lista.', 409);
  const productoId = escena.producto_id as string;
  if (!(await productoRecienAgregado(db, negocioId, productoId))) return error('Esa imagen solo se puede poner al agregar el producto', 409);
  const { data: foto, error: e1 } = await db.from('fotos').insert({
    producto_id: productoId, tipo: 'ilustrativa', ruta: escena.ruta, procedencia: 'ia', aprobada: true,
  }).select('id').single();
  if (e1) throw e1;
  return json({ foto_id: foto.id });
}

/**
 * Copia al bucket la foto elegida como foto ilustrativa del producto (así el
 * catálogo no depende del sitio de donde vino) y la deja en uso. Igual que
 * decidir_imagen del Coordinador, pero en cualquier etapa.
 */
async function usar(
  db: Db,
  usuario: ReturnType<typeof supabaseDelUsuario>,
  negocioId: string,
  imagenId: string,
): Promise<Response> {
  const { data: imagen, error: e0 } = await db.from('imagenes_encontradas')
    .select('id, producto_id, imagen_url, estado, foto_id')
    .eq('id', imagenId).eq('negocio_id', negocioId).maybeSingle();
  if (e0) throw e0;
  if (!imagen) return error('No encontré esa foto', 404);

  if (imagen.estado !== 'aprobada' || !imagen.foto_id) {
    let descarga: Awaited<ReturnType<typeof descargarImagen>>;
    try {
      descarga = await descargarImagen(imagen.imagen_url);
    } catch (e) {
      return error(`No pudimos traer esa foto (${(e as Error).message}). Prueba con otra.`, 422);
    }
    const ruta = `${negocioId}/${imagen.producto_id}/internet-${crypto.randomUUID()}.${descarga.extension}`;
    const subida = await db.storage.from(BUCKET).upload(ruta, descarga.bytes, { contentType: descarga.mime });
    if (subida.error) throw subida.error;
    const { data: foto, error: e1 } = await db.from('fotos').insert({
      producto_id: imagen.producto_id, tipo: 'ilustrativa', ruta, procedencia: 'internet', aprobada: true,
    }).select('id').single();
    if (e1) throw e1;

    // La que estaba en uso para este producto vuelve a quedar como propuesta.
    const { data: anteriores, error: e2 } = await db.from('imagenes_encontradas')
      .update({ estado: 'propuesta' })
      .eq('producto_id', imagen.producto_id).eq('estado', 'aprobada').neq('id', imagen.id)
      .select('foto_id');
    if (e2) throw e2;
    const fotosAnteriores = (anteriores ?? []).map((a) => a.foto_id).filter((id): id is string => Boolean(id));
    if (fotosAnteriores.length > 0) await db.from('fotos').update({ aprobada: false }).in('id', fotosAnteriores);

    await soltarFotosConIa(db, imagen.producto_id as string);
    const { error: e3 } = await db.from('imagenes_encontradas').update({ estado: 'aprobada', foto_id: foto.id }).eq('id', imagen.id);
    if (e3) throw e3;
    const { error: e4 } = await usuario.from('aprobaciones').insert({
      negocio_id: negocioId, entidad: 'imagen_encontrada', entidad_id: imagen.id, decision: 'aprobada',
    });
    if (e4) throw e4;
    imagen.foto_id = foto.id;
  }
  return json({ resultado: await armarImagen(db, negocioId, imagen.producto_id as string, imagen.foto_id as string) });
}

/** La foto que el dueño subió desde su navegador (ya está en el bucket y en fotos). */
async function fotoLista(db: Db, negocioId: string, productoId: string): Promise<Response> {
  const { data: producto, error: e0 } = await db.from('productos').select('id')
    .eq('id', productoId).eq('negocio_id', negocioId).maybeSingle();
  if (e0) throw e0;
  if (!producto) return error('No encontré ese producto', 404);
  const { data: fotos, error: e1 } = await db.from('fotos').select('id')
    .eq('producto_id', productoId).eq('tipo', 'original').order('created_at', { ascending: false }).limit(1);
  if (e1) throw e1;
  const foto = fotos?.[0];
  if (!foto) return error('No llegó la foto. Intenta subirla de nuevo.', 409);

  // Si había una foto de internet o creada con IA en uso, la del dueño pasa adelante.
  await soltarFotosDeInternet(db, productoId);
  await soltarFotosConIa(db, productoId);

  return json({ resultado: await armarImagen(db, negocioId, productoId, foto.id) });
}

/** Una imagen que el dueño creó con IA pasa a ser la foto del producto (como una de internet, marcada como ilustrativa). */
async function usarEscena(db: Db, negocioId: string, escenaId: string): Promise<Response> {
  const { data: escena, error: e0 } = await db.from('escenas').select('id, producto_id, estado, ruta')
    .eq('id', escenaId).eq('negocio_id', negocioId).maybeSingle();
  if (e0) throw e0;
  if (!escena) return error('No encontré esa imagen', 404);
  if (escena.estado !== 'lista' || !escena.ruta) return error('Esa imagen todavía no está lista.', 409);
  const productoId = escena.producto_id as string;

  const { data: existente, error: e1 } = await db.from('fotos').select('id')
    .eq('producto_id', productoId).eq('ruta', escena.ruta).eq('procedencia', 'ia').limit(1);
  if (e1) throw e1;
  let fotoId = existente?.[0]?.id as string | undefined;
  if (fotoId) {
    const { error: e2 } = await db.from('fotos').update({ aprobada: true }).eq('id', fotoId);
    if (e2) throw e2;
  } else {
    const { data: foto, error: e2 } = await db.from('fotos').insert({
      producto_id: productoId, tipo: 'ilustrativa', ruta: escena.ruta, procedencia: 'ia', aprobada: true,
    }).select('id').single();
    if (e2) throw e2;
    fotoId = foto.id as string;
  }
  await soltarFotosDeInternet(db, productoId);
  await soltarFotosConIa(db, productoId, fotoId);
  return json({ resultado: await armarImagen(db, negocioId, productoId, fotoId) });
}

/**
 * Con la foto nueva, la imagen de catálogo según la etapa: en la revisión el
 * Diseñador prepara otra; con las imágenes ya aprobadas entra la foto con la
 * plantilla de la marca; antes del Diseñador, él la usará cuando llegue.
 */
async function armarImagen(db: Db, negocioId: string, productoId: string, fotoId: string): Promise<ResultadoDeFoto> {
  const resultado = queHacerConFotoNueva(await ultimaEjecucion(db, negocioId)) ?? 'la_usara_el_disenador';
  if (resultado === 'rehaciendo') {
    await aplicarEvento(db, negocioId, { tipo: 'pieza_rehacer', producto_id: productoId, comentario: COMENTARIO_DE_FOTO_NUEVA });
  } else if (resultado === 'lista') {
    const { data: marca, error: e1 } = await db.from('marcas').select('id')
      .eq('negocio_id', negocioId).eq('estado', 'aprobada').order('version', { ascending: false }).limit(1).maybeSingle();
    if (e1) throw e1;
    const { error: e2 } = await db.from('piezas').insert({
      negocio_id: negocioId,
      producto_id: productoId,
      plantilla_id: PLANTILLA,
      foto_id: fotoId,
      marca_id: marca?.id ?? null,
      composicion: composicionOriginal('original', 'Agregaste esta foto después de revisar las imágenes.'),
      aprobada: true,
    });
    if (e2) throw e2;
  }
  return resultado;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error('Método no permitido', 405);

  const lectura = PedidoDeFotos.safeParse(await req.json().catch(() => null));
  if (!lectura.success) return error('Pedido no válido', 400, describirErrores(lectura.error));
  const pedido = lectura.data;

  const usuario = supabaseDelUsuario(req);
  const { data: negocio } = await usuario.from('negocios').select('id, dueno_id').eq('id', pedido.negocio_id).maybeSingle();
  const { data: sesion } = await usuario.auth.getUser();
  if (!negocio || !sesion.user || negocio.dueno_id !== sesion.user.id) {
    return error('Este negocio no es tuyo', 403);
  }

  const db = supabaseServicio();
  try {
    switch (pedido.accion) {
      case 'buscar':
        return await buscar(db, negocio.id, pedido.producto_id, pedido.consulta);
      case 'usar':
        return await usar(db, usuario, negocio.id, pedido.imagen_id);
      case 'foto_lista':
        return await fotoLista(db, negocio.id, pedido.producto_id);
      case 'usar_escena':
        return await usarEscena(db, negocio.id, pedido.escena_id);
      case 'buscar_para_nuevo':
        return await buscarParaNuevo(db, negocio.id, pedido);
      case 'adoptar_encontrada':
        return await adoptarEncontrada(db, usuario, negocio.id, pedido.producto_id, pedido.foto);
      case 'adoptar_escena':
        return await adoptarEscena(db, negocio.id, pedido.escena_id);
    }
  } catch (e) {
    console.error('crearticulo-fotos', e);
    return error((e as Error).message ?? 'No se pudo completar el pedido', 500);
  }
});
