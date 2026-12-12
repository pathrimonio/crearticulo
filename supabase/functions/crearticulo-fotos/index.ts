// Fotos para productos guardados sin imagen. Lo llama la web del dueño con su
// sesión desde la pantalla de imágenes. Dos caminos:
//  - buscar: fotos en internet con Tavily (como el Buscador), para elegir una.
//  - usar / foto_lista / usar_escena: la foto elegida en internet, la que el
//    dueño subió o la que creó con IA se usa para la imagen de catálogo con
//    los colores y el diseño de su marca.
//  - buscar_para_nuevo / adoptar_encontrada / adoptar_escena: la foto que se
//    pide al agregar un producto. Se busca con el nombre y lo que contó el
//    dueño antes de guardarlo (Google con Serper, Tavily, Pixabay y
//    Openverse), y la elegida queda como su foto antes de que el
//    Coordinador lo reciba, así el Diseñador la usa desde el principio.
// Tope de búsquedas por producto; cada una queda anotada en costos_api, con
// cuántas fotos trajo (las que no trajeron ninguna no se descuentan).
import {
  buscarEnOpenverse,
  buscarEnPixabay,
  buscarEnSerper,
  buscarEnTavily,
  CACHE_DE_PIXABAY_HORAS,
  combinarImagenes,
  consultaParaCache,
  type ImagenLibre,
  intercalar,
  LICENCIA_DEL_SITIO,
  ordenarFotosParaNuevo,
  busquedasDisponibles,
  busquedasParaNuevosDeHoy,
  consultaParaProductoNuevo,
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
 * devuelve las opciones para que elija una en el mismo formulario. Busca a la
 * vez en Google (Serper), en el buscador web (Tavily) y en dos bancos de fotos
 * libres (Pixabay y Openverse); la que no tiene su clave o no responde se
 * salta. Primero van las que coinciden con el producto y después las libres.
 * Cada fuente se anota en costos_api sin producto (las gratis con costo 0) y
 * hay un tope de búsquedas por día para el negocio.
 */
async function buscarParaNuevo(
  db: Db,
  negocioId: string,
  pedido: { nombre: string; notas?: string; consulta?: string },
): Promise<Response> {
  const claves = {
    tavily: Deno.env.get('TAVILY_API_KEY')?.trim() || null,
    serper: Deno.env.get('SERPER_API_KEY')?.trim() || null,
    pixabay: Deno.env.get('PIXABAY_API_KEY')?.trim() || null,
  };

  const [{ data: negocio, error: e1 }, { data: anotadas, error: e2 }] = await Promise.all([
    db.from('negocios').select('rubro').eq('id', negocioId).single(),
    db.from('costos_api').select('servicio')
      .eq('negocio_id', negocioId).eq('agente', AGENTE).eq('tipo', 'busqueda').is('producto_id', null)
      .gte('created_at', inicioDelDia()).limit(500),
  ]);
  if (e1 || e2) throw e1 ?? e2;
  // Cada búsqueda deja una fila por fuente: las hechas hoy son las de la fuente que más tiene.
  const porFuente = new Map<string, number>();
  for (const fila of anotadas ?? []) porFuente.set(fila.servicio, (porFuente.get(fila.servicio) ?? 0) + 1);
  const hechas = Math.max(0, ...porFuente.values());
  if (busquedasParaNuevosDeHoy(hechas) === 0) {
    return error('Hoy ya buscaste muchas fotos. Sube una foto tuya o créala con IA.', 429);
  }

  const consulta = consultaParaProductoNuevo(pedido.nombre, pedido.notas, negocio.rubro, pedido.consulta);
  const [tavily, serper, pixabay, openverse] = await Promise.allSettled([
    claves.tavily ? buscarEnTavily(consulta, { clave: claves.tavily }) : Promise.resolve(null),
    claves.serper ? buscarEnSerper(consulta, { clave: claves.serper }) : Promise.resolve(null),
    claves.pixabay ? pixabayConCache(db, consulta, claves.pixabay) : Promise.resolve(null),
    buscarEnOpenverse(consulta),
  ]);
  const lista = <T>(r: PromiseSettledResult<T | null>): T | null => (r.status === 'fulfilled' ? r.value : null);
  const fallas = [tavily, serper, pixabay, openverse]
    .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    .map((r) => (r.reason as Error)?.message ?? String(r.reason));
  if (fallas.length > 0) console.warn('crearticulo-fotos buscar_para_nuevo fuentes que fallaron', JSON.stringify(fallas));
  const deTavily = lista(tavily);
  const deSerper = lista(serper);
  const dePixabay = lista(pixabay);
  const deOpenverse = lista(openverse);
  if (!deTavily && !deSerper && !dePixabay && !deOpenverse) {
    return error(`El buscador de fotos no respondió (${fallas[0] ?? 'sin fuentes'}). Intenta de nuevo o sube tu foto.`, 502);
  }

  // Las que coinciden con el producto: Google primero, después el buscador web.
  const deGoogle = new Set((deSerper?.imagenes ?? []).map((i) => i.imagen_url));
  const coincidentes: FotoParaNuevo[] = fotosParaProponer({
    imagenes: combinarImagenes(deSerper?.imagenes ?? [], deTavily?.imagenes ?? []),
    sueltas: deTavily?.sueltas ?? [],
  }, null)
    .filter((c) => c.imagen_url.startsWith('https://'))
    .map((c): FotoParaNuevo => ({
      imagen_url: c.imagen_url, pagina_url: c.pagina_url, pagina_titulo: c.pagina_titulo, dominio: c.dominio,
      de_la_marca: c.de_la_marca, fuente: deGoogle.has(c.imagen_url) ? 'serper' : 'tavily',
      licencia: LICENCIA_DEL_SITIO, autor: '',
    }));
  const libre = (fuente: 'pixabay' | 'openverse') => (i: ImagenLibre): FotoParaNuevo => ({
    imagen_url: i.imagen_url, pagina_url: i.pagina_url, pagina_titulo: i.pagina_titulo, dominio: i.dominio,
    de_la_marca: false, fuente, licencia: i.licencia, autor: i.autor,
    ...(i.descarga_url ? { descarga_url: i.descarga_url } : {}),
  });
  const libres = intercalar((dePixabay?.imagenes ?? []).map(libre('pixabay')), (deOpenverse ?? []).map(libre('openverse')));
  const fotos = ordenarFotosParaNuevo(coincidentes, libres);

  const cuantas = (fuente: FotoParaNuevo['fuente']) => fotos.filter((f) => f.fuente === fuente).length;
  const anotar: Promise<void>[] = [];
  if (deTavily) {
    anotar.push(registrarCosto(db, {
      negocio_id: negocioId, producto_id: null, agente: AGENTE,
      servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic', imagenes: cuantas('tavily'),
      creditos: deTavily.creditos, costo_usd: costoDeTavily(deTavily.creditos),
    }));
  }
  if (deSerper) {
    anotar.push(registrarCosto(db, {
      negocio_id: negocioId, producto_id: null, agente: AGENTE,
      servicio: 'serper', tipo: 'busqueda', modelo: 'serper-images', imagenes: cuantas('serper'),
      creditos: deSerper.creditos, costo_usd: 0, gratuita: true,
    }));
  }
  if (dePixabay) {
    anotar.push(registrarCosto(db, {
      negocio_id: negocioId, producto_id: null, agente: AGENTE,
      servicio: 'pixabay', tipo: 'busqueda', modelo: dePixabay.de_cache ? 'pixabay-cache' : 'pixabay',
      imagenes: cuantas('pixabay'), creditos: 0, costo_usd: 0, gratuita: true,
    }));
  }
  if (deOpenverse) {
    anotar.push(registrarCosto(db, {
      negocio_id: negocioId, producto_id: null, agente: AGENTE,
      servicio: 'openverse', tipo: 'busqueda', modelo: 'openverse', imagenes: cuantas('openverse'),
      creditos: 0, costo_usd: 0, gratuita: true,
    }));
  }
  await Promise.all(anotar);
  console.log('crearticulo-fotos buscar_para_nuevo', JSON.stringify({
    negocio_id: negocioId, propuestas: fotos.length,
    fuentes: { tavily: cuantas('tavily'), serper: cuantas('serper'), pixabay: cuantas('pixabay'), openverse: cuantas('openverse') },
  }));
  return json({ fotos, consulta, restantes: busquedasParaNuevosDeHoy(hechas + 1) });
}

/**
 * Pixabay pide guardar cada respuesta 24 horas: si la misma consulta ya se
 * hizo en ese tiempo, se usa la guardada y no se le vuelve a pedir.
 */
async function pixabayConCache(db: Db, consulta: string, clave: string): Promise<{ imagenes: ImagenLibre[]; de_cache: boolean }> {
  const llave = consultaParaCache(consulta);
  const desde = new Date(Date.now() - CACHE_DE_PIXABAY_HORAS * 60 * 60 * 1000).toISOString();
  const { data: guardada } = await db.from('cache_de_busquedas').select('respuesta')
    .eq('servicio', 'pixabay').eq('consulta', llave).gte('created_at', desde).maybeSingle();
  if (guardada && Array.isArray(guardada.respuesta)) return { imagenes: guardada.respuesta as ImagenLibre[], de_cache: true };
  const imagenes = await buscarEnPixabay(consulta, { clave });
  const { error: e } = await db.from('cache_de_busquedas').upsert(
    { servicio: 'pixabay', consulta: llave, respuesta: imagenes, created_at: new Date().toISOString() },
    { onConflict: 'servicio,consulta' },
  );
  if (e) console.warn('crearticulo-fotos no se pudo guardar la caché de Pixabay', e.message);
  return { imagenes, de_cache: false };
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
    descarga = await descargarImagen(elegida.descarga_url ?? elegida.imagen_url);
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
    fuente: elegida.fuente, licencia: elegida.licencia || null, autor: elegida.autor || null,
  }, { onConflict: 'producto_id,imagen_url' }).select('id').single();
  if (e2) throw e2;
  const { error: e3 } = await usuario.from('aprobaciones').insert({
    negocio_id: negocioId, entidad: 'imagen_encontrada', entidad_id: imagen.id, decision: 'aprobada',
  });
  if (e3) throw e3;
  return json({ foto_id: foto.id });
}

/**
 * Las otras fotos de internet que eligió al agregar el producto: se guardan
 * como su galería (tipo 'galeria'), con el crédito de cada una. La principal
 * no cambia. Si alguna no se puede traer, se guardan las demás y se avisa.
 */
async function adoptarGaleria(db: Db, negocioId: string, productoId: string, fotos: FotoParaNuevo[]): Promise<Response> {
  if (!(await productoRecienAgregado(db, negocioId, productoId))) return error('Esas fotos solo se pueden poner al agregar el producto', 409);
  let guardadas = 0;
  const fallidas: string[] = [];
  for (const elegida of fotos) {
    try {
      const descarga = await descargarImagen(elegida.descarga_url ?? elegida.imagen_url);
      const ruta = `${negocioId}/${productoId}/galeria-${crypto.randomUUID()}.${descarga.extension}`;
      const subida = await db.storage.from(BUCKET).upload(ruta, descarga.bytes, { contentType: descarga.mime });
      if (subida.error) throw subida.error;
      const { error: e1 } = await db.from('fotos').insert({
        producto_id: productoId, tipo: 'galeria', ruta, procedencia: 'internet', aprobada: true,
        pagina_url: elegida.pagina_url, dominio: elegida.dominio, fuente: elegida.fuente,
        licencia: elegida.licencia || null, autor: elegida.autor || null,
      });
      if (e1) throw e1;
      guardadas += 1;
    } catch (e) {
      console.warn('crearticulo-fotos galería: no se pudo guardar una foto', elegida.dominio, (e as Error).message);
      fallidas.push(elegida.dominio);
    }
  }
  return json({ guardadas, fallidas });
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
      case 'adoptar_galeria':
        return await adoptarGaleria(db, negocio.id, pedido.producto_id, pedido.fotos);
      case 'adoptar_escena':
        return await adoptarEscena(db, negocio.id, pedido.escena_id);
    }
  } catch (e) {
    console.error('crearticulo-fotos', e);
    return error((e as Error).message ?? 'No se pudo completar el pedido', 500);
  }
});
