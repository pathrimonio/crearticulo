import { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { describirErrores } from './esquemas.ts';
import type { ClienteModelo } from './estratega.ts';
import type { InvestigacionParaRedactor } from './redactor.ts';
import { pedirJsonValido } from './respuesta.ts';

/**
 * Buscador de productos (US-CRE-21). Para cada producto que el dueño marcó
 * como de marca comercial, busca la página del producto en el sitio de la
 * marca, toma de ahí sus fotos y sus datos técnicos, y deja todo para que el
 * dueño lo revise:
 * - las fotos quedan como propuestas, con la página de donde salieron, y solo
 *   se usan si el dueño las aprueba;
 * - los datos pasan al Redactor, que los marca como no confirmados.
 *
 * De dónde sale la página:
 * 1. El enlace que pegó el dueño en el alta (no cuesta nada más que la
 *    llamada al modelo que resume la página).
 * 2. Si no pegó ninguno, el buscador web Tavily con la marca y el modelo,
 *    solo si existe su clave (TAVILY_API_KEY). Trae páginas y las fotos de
 *    cada página, así cada foto llega con su fuente. Sin clave, el Buscador
 *    no busca y el Redactor sigue con lo que sabe del modelo, marcado para
 *    confirmar.
 *
 * No se usa la búsqueda de Google integrada en Gemini: sus condiciones no
 * dejan guardar lo encontrado ni seguir sus enlaces para leer las páginas.
 */

// ---------------------------------------------------------------------------
// Direcciones seguras
// ---------------------------------------------------------------------------

/** Nombres que nunca se piden desde el servidor: la red interna no se toca. */
const NOMBRES_PRIVADOS = /^(localhost|.*\.local|.*\.localhost|.*\.internal|.*\.lan|.*\.home|metadata\.google\.internal)$/i;

/**
 * Una dirección que se puede pedir desde el servidor sin riesgo: https, con
 * un nombre de dominio público (no una IP ni un nombre de la red interna) y
 * sin usuario ni contraseña en la dirección.
 */
export function esUrlPublica(texto: string): boolean {
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes('.')) return false;
  if (NOMBRES_PRIVADOS.test(host)) return false;
  // IPv4 o IPv6 escritas a mano: se rechazan todas.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[') || host.includes(':')) return false;
  return true;
}

/** "www.samsung.com" → "samsung.com". */
export function dominioDe(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Convierte una dirección relativa de la página en una absoluta y segura, o null. */
export function resolverUrl(relativa: string, base: string): string | null {
  try {
    const url = new URL(relativa.trim(), base).toString();
    return esUrlPublica(url) ? url : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Leer la página del producto
// ---------------------------------------------------------------------------

export const TEXTO_MAXIMO_DE_PAGINA = 12000;
export const IMAGENES_MAXIMAS = 6;

export interface PaginaLeida {
  url: string;
  dominio: string;
  titulo: string;
  /** Fotos del producto que la página declara (og:image, datos de producto). */
  imagenes: string[];
  /** El texto visible de la página, recortado. */
  texto: string;
  /** Los datos de producto que la página publica para buscadores (JSON-LD), en texto. */
  datos: string | null;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodificar(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (entidad, nombre: string) => ENTIDADES[nombre.toLowerCase()] ?? entidad);
}

function atributo(etiqueta: string, nombre: string): string | null {
  const encontrado = new RegExp(`\\b${nombre}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(etiqueta);
  if (!encontrado) return null;
  return decodificar(encontrado[2] ?? encontrado[3] ?? encontrado[4] ?? '');
}

/** Una foto se acepta si es JPG, PNG o WEBP (o no dice su formato). Nada de SVG, GIF ni iconos. */
export function pareceFotoDeProducto(url: string): boolean {
  const ruta = (() => {
    try {
      return new URL(url).pathname.toLowerCase();
    } catch {
      return '';
    }
  })();
  if (/\.(svg|gif|ico|bmp|avif)$/.test(ruta)) return false;
  if (/(logo|favicon|sprite|icon|placeholder)/.test(ruta)) return false;
  return true;
}

/** Junta las direcciones de imagen de un valor JSON-LD: texto, lista u objeto con url. */
function imagenesDeJson(valor: unknown): string[] {
  if (typeof valor === 'string') return [valor];
  if (Array.isArray(valor)) return valor.flatMap(imagenesDeJson);
  if (valor && typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>;
    if (typeof objeto.url === 'string') return [objeto.url];
    if (typeof objeto.contentUrl === 'string') return [objeto.contentUrl];
  }
  return [];
}

/** Busca, dentro de un JSON-LD, los objetos de tipo Product. */
function productosDeJson(valor: unknown): Record<string, unknown>[] {
  if (Array.isArray(valor)) return valor.flatMap(productosDeJson);
  if (!valor || typeof valor !== 'object') return [];
  const objeto = valor as Record<string, unknown>;
  const tipo = objeto['@type'];
  const tipos = Array.isArray(tipo) ? tipo : [tipo];
  const propios = tipos.some((t) => typeof t === 'string' && /^(Product|ProductModel|IndividualProduct)$/i.test(t)) ? [objeto] : [];
  return [...propios, ...productosDeJson(objeto['@graph'])];
}

/** Los datos de un Product de JSON-LD en líneas de texto: nombre, marca, descripción y propiedades. */
function datosDeProducto(producto: Record<string, unknown>): string {
  const marca = producto.brand;
  const nombreDeMarca = typeof marca === 'string' ? marca : (marca as { name?: unknown } | undefined)?.name;
  const lineas = [
    typeof producto.name === 'string' ? `Nombre: ${producto.name}` : '',
    typeof nombreDeMarca === 'string' ? `Marca: ${nombreDeMarca}` : '',
    typeof producto.model === 'string' ? `Modelo: ${producto.model}` : '',
    typeof producto.sku === 'string' ? `SKU: ${producto.sku}` : '',
    typeof producto.description === 'string' ? `Descripción: ${producto.description}` : '',
  ];
  const propiedades = Array.isArray(producto.additionalProperty) ? producto.additionalProperty : [];
  for (const propiedad of propiedades as { name?: unknown; value?: unknown }[]) {
    if (typeof propiedad?.name === 'string' && (typeof propiedad.value === 'string' || typeof propiedad.value === 'number')) {
      lineas.push(`${propiedad.name}: ${propiedad.value}`);
    }
  }
  return lineas.filter(Boolean).join('\n');
}

/**
 * Lee la página del producto sin ejecutar nada: título, fotos declaradas
 * (og:image, twitter:image, image_src y las del JSON-LD de producto), los
 * datos de producto para buscadores y el texto visible.
 */
export function leerPagina(html: string, url: string): PaginaLeida {
  const imagenes: string[] = [];
  const agregar = (direccion: string | null) => {
    if (!direccion) return;
    const absoluta = resolverUrl(direccion, url);
    if (absoluta && pareceFotoDeProducto(absoluta) && !imagenes.includes(absoluta)) imagenes.push(absoluta);
  };

  const bloquesJson = [...html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const productos: Record<string, unknown>[] = [];
  for (const bloque of bloquesJson) {
    try {
      productos.push(...productosDeJson(JSON.parse(bloque[1]!.trim())));
    } catch {
      // Un bloque mal escrito no impide leer el resto.
    }
  }
  for (const producto of productos) for (const imagen of imagenesDeJson(producto.image)) agregar(imagen);

  for (const etiqueta of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const clave = (atributo(etiqueta, 'property') ?? atributo(etiqueta, 'name') ?? '').toLowerCase();
    if (['og:image', 'og:image:secure_url', 'og:image:url', 'twitter:image', 'twitter:image:src'].includes(clave)) {
      agregar(atributo(etiqueta, 'content'));
    }
  }
  for (const etiqueta of html.match(/<link\b[^>]*>/gi) ?? []) {
    if ((atributo(etiqueta, 'rel') ?? '').toLowerCase() === 'image_src') agregar(atributo(etiqueta, 'href'));
  }

  const tituloOg = (html.match(/<meta\b[^>]*>/gi) ?? [])
    .find((e) => (atributo(e, 'property') ?? '').toLowerCase() === 'og:title');
  const titulo = decodificar(
    (tituloOg ? atributo(tituloOg, 'content') : null)
      ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
      ?? '',
  ).replace(/\s+/g, ' ').trim().slice(0, 200);

  const texto = decodificar(
    html
      .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div|\/dt|\/dd|\/th|\/td)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, TEXTO_MAXIMO_DE_PAGINA);

  const datos = productos.map(datosDeProducto).filter(Boolean).join('\n\n').slice(0, 4000) || null;
  return { url, dominio: dominioDe(url), titulo, imagenes: imagenes.slice(0, IMAGENES_MAXIMAS), texto, datos };
}

// ---------------------------------------------------------------------------
// Descargas con límites
// ---------------------------------------------------------------------------

export const PAGINA_TAMANO_MAXIMO = 2 * 1024 * 1024;
export const IMAGEN_TAMANO_MAXIMO = 10 * 1024 * 1024;
export const REDIRECCIONES_MAXIMAS = 3;
export const TIPOS_DE_IMAGEN_ACEPTADOS = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Un nombre de cliente genérico: no lleva datos del negocio ni del dueño. */
export const AGENTE_DE_USUARIO = 'Crearticulo/0.1 (lector de fichas de producto)';

/**
 * Pide una dirección pública siguiendo como mucho 3 redirecciones, y revisa
 * cada salto: si una redirección lleva a una dirección privada, se corta.
 */
export async function pedirSeguro(
  url: string,
  opciones: { fetch?: typeof fetch; acepta: string; tiempo?: number },
): Promise<Response> {
  const pedir = opciones.fetch ?? fetch;
  let actual = url;
  for (let salto = 0; salto <= REDIRECCIONES_MAXIMAS; salto += 1) {
    if (!esUrlPublica(actual)) throw new Error('La dirección no es pública o no usa https');
    const respuesta = await pedir(actual, {
      redirect: 'manual',
      headers: { accept: opciones.acepta, 'user-agent': AGENTE_DE_USUARIO },
      signal: AbortSignal.timeout(opciones.tiempo ?? 10000),
    });
    if (respuesta.status >= 300 && respuesta.status < 400) {
      const destino = respuesta.headers.get('location');
      if (!destino) throw new Error('La página redirige sin decir a dónde');
      actual = new URL(destino, actual).toString();
      continue;
    }
    if (!respuesta.ok) throw new Error(`La página respondió ${respuesta.status}`);
    return respuesta;
  }
  throw new Error('La página redirige demasiadas veces');
}

/** Lee el cuerpo sin pasar del tamaño máximo. */
async function leerConLimite(respuesta: Response, maximo: number): Promise<Uint8Array> {
  const declarado = Number(respuesta.headers.get('content-length') ?? '0');
  if (declarado > maximo) throw new Error('El archivo es demasiado grande');
  if (!respuesta.body) return new Uint8Array(await respuesta.arrayBuffer()).slice(0, maximo);
  const lector = respuesta.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await lector.cancel();
      throw new Error('El archivo es demasiado grande');
    }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let posicion = 0;
  for (const parte of partes) {
    bytes.set(parte, posicion);
    posicion += parte.byteLength;
  }
  return bytes;
}

/** Descarga la página del producto (HTML de hasta 2 MB). */
export async function descargarPagina(url: string, pedir?: typeof fetch): Promise<PaginaLeida> {
  const respuesta = await pedirSeguro(url, { fetch: pedir, acepta: 'text/html,application/xhtml+xml' });
  const tipo = (respuesta.headers.get('content-type') ?? '').toLowerCase();
  if (tipo && !tipo.includes('html')) throw new Error('La dirección no es una página web');
  const bytes = await leerConLimite(respuesta, PAGINA_TAMANO_MAXIMO);
  return leerPagina(new TextDecoder().decode(bytes), respuesta.url || url);
}

/** Descarga una foto aprobada por el dueño: JPG, PNG o WEBP de hasta 10 MB. */
export async function descargarImagen(url: string, pedir?: typeof fetch): Promise<{ bytes: Uint8Array; mime: string; extension: string }> {
  const respuesta = await pedirSeguro(url, { fetch: pedir, acepta: TIPOS_DE_IMAGEN_ACEPTADOS.join(',') });
  const mime = (respuesta.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!(TIPOS_DE_IMAGEN_ACEPTADOS as readonly string[]).includes(mime)) {
    throw new Error('Esa imagen no es JPG, PNG ni WEBP');
  }
  const bytes = await leerConLimite(respuesta, IMAGEN_TAMANO_MAXIMO);
  if (bytes.byteLength === 0) throw new Error('La imagen está vacía');
  const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return { bytes, mime, extension };
}

// ---------------------------------------------------------------------------
// Buscador web (opcional): Tavily, solo con su clave
// ---------------------------------------------------------------------------

export interface ResultadoWeb {
  url: string;
  titulo: string;
  dominio: string;
}

export const ORIGENES_DE_IMAGEN = ['enlace_del_dueno', 'buscador_web'] as const;
export type OrigenDeImagen = (typeof ORIGENES_DE_IMAGEN)[number];

export interface ImagenCandidata {
  imagen_url: string;
  pagina_url: string;
  pagina_titulo: string;
  dominio: string;
  origen: OrigenDeImagen;
  /** La página es del sitio de la marca (o la que dio el dueño). */
  de_la_marca: boolean;
}

const ImagenDeTavily = z.union([
  z.string(),
  z.object({ url: z.string(), description: z.string().optional() }).passthrough(),
]);

const RespuestaTavily = z.object({
  results: z.array(z.object({
    url: z.string(),
    title: z.string().nullish(),
    images: z.array(ImagenDeTavily).nullish(),
  }).passthrough()).default([]),
  /** Las fotos sueltas de la búsqueda: Tavily no dice de qué página salen. */
  images: z.array(ImagenDeTavily).nullish(),
  usage: z.object({ credits: z.number().nonnegative() }).passthrough().nullish(),
}).passthrough();

export interface ImagenDeBusqueda {
  imagen_url: string;
  pagina_url: string;
  pagina_titulo: string;
  dominio: string;
}

export interface ResultadoDeTavily {
  paginas: ResultadoWeb[];
  /** Solo las fotos que Tavily trae dentro de un resultado: así cada una tiene su página de origen. */
  imagenes: ImagenDeBusqueda[];
  /**
   * Las fotos sueltas (las de "images" arriba, sin página). Solo sirven de
   * respaldo cuando no hay ninguna con página: su origen es el sitio que guarda
   * la foto, y ese es el que ve el dueño.
   */
  sueltas: ImagenDeBusqueda[];
  /** Los créditos que cobró Tavily por el pedido. */
  creditos: number;
}

/**
 * Lee la respuesta de Tavily. Las fotos sueltas (las de "images" arriba, sin
 * página) van aparte: se proponen solo si no hay ninguna con página, y el dueño
 * ve el sitio que guarda la foto.
 */
export function leerRespuestaTavily(json: unknown): ResultadoDeTavily {
  const lectura = RespuestaTavily.safeParse(json);
  if (!lectura.success) return { paginas: [], imagenes: [], sueltas: [], creditos: CREDITOS_POR_BUSQUEDA };
  const paginas: ResultadoWeb[] = [];
  const imagenes: ImagenDeBusqueda[] = [];
  for (const r of lectura.data.results) {
    if (!esUrlPublica(r.url)) continue;
    const titulo = (r.title ?? '').slice(0, 200);
    const dominio = dominioDe(r.url);
    paginas.push({ url: r.url, titulo, dominio });
    for (const imagen of r.images ?? []) {
      const url = typeof imagen === 'string' ? imagen : imagen.url;
      if (!esUrlPublica(url) || !pareceFotoDeProducto(url)) continue;
      imagenes.push({ imagen_url: url, pagina_url: r.url, pagina_titulo: titulo, dominio });
    }
  }
  const sueltas: ImagenDeBusqueda[] = [];
  for (const imagen of lectura.data.images ?? []) {
    const url = typeof imagen === 'string' ? imagen : imagen.url;
    if (!esUrlPublica(url) || !pareceFotoDeProducto(url)) continue;
    const titulo = typeof imagen === 'string' ? '' : (imagen.description ?? '').slice(0, 200);
    sueltas.push({ imagen_url: url, pagina_url: url, pagina_titulo: titulo, dominio: dominioDe(url) });
  }
  return { paginas, imagenes, sueltas, creditos: lectura.data.usage?.credits ?? CREDITOS_POR_BUSQUEDA };
}

/** Un pedido por producto: la búsqueda básica de Tavily cuesta 1 crédito y trae páginas y fotos. */
export const PEDIDOS_DE_BUSQUEDA_POR_PRODUCTO = 1;
export const CREDITOS_POR_BUSQUEDA = 1;
export const URL_TAVILY = 'https://api.tavily.com/search';
/** Cuánto se espera a Tavily antes de avisar que no respondió. */
export const ESPERA_DE_TAVILY_MS = 20_000;

export async function buscarEnTavily(
  consulta: string,
  opciones: { clave: string; fetch?: typeof fetch; esperaMs?: number },
): Promise<ResultadoDeTavily> {
  const pedir = opciones.fetch ?? fetch;
  let respuesta: Response;
  try {
    respuesta = await pedir(URL_TAVILY, {
      method: 'POST',
      // Que nunca quede esperando: si Tavily no contesta, se avisa al dueño.
      signal: AbortSignal.timeout(opciones.esperaMs ?? ESPERA_DE_TAVILY_MS),
      headers: { authorization: `Bearer ${opciones.clave}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        query: consulta,
        search_depth: 'basic',
        topic: 'general',
        max_results: 8,
        include_images: true,
        include_usage: true,
        auto_parameters: false,
      }),
    });
  } catch (e) {
    const nombre = (e as Error)?.name;
    if (nombre === 'TimeoutError' || nombre === 'AbortError') throw new Error('Tavily tardó demasiado en responder');
    throw e;
  }
  if (!respuesta.ok) {
    const motivo = respuesta.status === 401
      ? 'la clave de Tavily no es válida'
      : respuesta.status === 432 || respuesta.status === 433
        ? 'se acabaron los créditos de Tavily'
        : respuesta.status === 429
          ? 'Tavily recibió demasiados pedidos seguidos'
          : `Tavily respondió ${respuesta.status}`;
    throw new Error(motivo);
  }
  return leerRespuestaTavily(await respuesta.json());
}

// ---------------------------------------------------------------------------
// Serper: imágenes de Google
// ---------------------------------------------------------------------------

/**
 * Serper (serper.dev) devuelve las imágenes de Google con la página de donde
 * salen. Se usa además de Tavily para la foto de un producto nuevo; regala
 * créditos al registrarse, así que se anota con costo 0.
 */
export const URL_SERPER_IMAGENES = 'https://google.serper.dev/images';
export const ESPERA_DE_SERPER_MS = 15_000;
export const IMAGENES_DE_SERPER = 10;

const RespuestaSerper = z.object({
  images: z.array(z.object({
    title: z.string().optional(),
    imageUrl: z.string(),
    link: z.string().optional(),
    domain: z.string().optional(),
  }).passthrough()).optional().default([]),
  credits: z.number().optional(),
}).passthrough();

export interface ResultadoDeSerper {
  imagenes: ImagenDeBusqueda[];
  /** Los créditos que usó el pedido (1 si Serper no lo dice). */
  creditos: number;
}

/** Lee la respuesta de Serper: solo fotos públicas en https, cada una con su página. */
export function leerRespuestaSerper(json: unknown): ResultadoDeSerper {
  const lectura = RespuestaSerper.safeParse(json);
  if (!lectura.success) return { imagenes: [], creditos: 1 };
  const imagenes: ImagenDeBusqueda[] = [];
  for (const imagen of lectura.data.images) {
    const url = imagen.imageUrl;
    if (!esUrlPublica(url) || !pareceFotoDeProducto(url)) continue;
    const pagina = imagen.link && esUrlPublica(imagen.link) ? imagen.link : url;
    imagenes.push({
      imagen_url: url,
      pagina_url: pagina,
      pagina_titulo: (imagen.title ?? '').slice(0, 200),
      dominio: dominioDe(pagina),
    });
  }
  return { imagenes, creditos: lectura.data.credits ?? 1 };
}

export async function buscarEnSerper(
  consulta: string,
  opciones: { clave: string; fetch?: typeof fetch; esperaMs?: number },
): Promise<ResultadoDeSerper> {
  const pedir = opciones.fetch ?? fetch;
  let respuesta: Response;
  try {
    respuesta = await pedir(URL_SERPER_IMAGENES, {
      method: 'POST',
      signal: AbortSignal.timeout(opciones.esperaMs ?? ESPERA_DE_SERPER_MS),
      headers: { 'x-api-key': opciones.clave, 'content-type': 'application/json' },
      body: JSON.stringify({ q: consulta, gl: 'pe', hl: 'es', num: IMAGENES_DE_SERPER }),
    });
  } catch (e) {
    const nombre = (e as Error)?.name;
    if (nombre === 'TimeoutError' || nombre === 'AbortError') throw new Error('Serper tardó demasiado en responder');
    throw e;
  }
  if (!respuesta.ok) {
    const motivo = respuesta.status === 401 || respuesta.status === 403
      ? 'la clave de Serper no es válida o se acabaron sus créditos'
      : respuesta.status === 429
        ? 'Serper recibió demasiados pedidos seguidos'
        : `Serper respondió ${respuesta.status}`;
    throw new Error(motivo);
  }
  return leerRespuestaSerper(await respuesta.json());
}

// ---------------------------------------------------------------------------
// Fotos libres: Pixabay (con clave gratis) y Openverse (sin clave)
// ---------------------------------------------------------------------------

/** Una foto de un banco de fotos libres: trae su licencia y su autor. */
export interface ImagenLibre extends ImagenDeBusqueda {
  licencia: string;
  autor: string;
  /** La versión grande para guardar en el bucket (la de imagen_url es la de la vista previa). */
  descarga_url?: string;
}

/**
 * Pixabay pide guardar sus respuestas 24 horas y no enlazar sus fotos de
 * forma permanente: la vista previa se muestra mientras se elige y la elegida
 * se copia al bucket.
 */
export const URL_PIXABAY = 'https://pixabay.com/api/';
export const ESPERA_DE_FOTOS_LIBRES_MS = 12_000;
export const CACHE_DE_PIXABAY_HORAS = 24;
export const LICENCIA_DE_PIXABAY = 'Licencia de Pixabay';

const RespuestaPixabay = z.object({
  hits: z.array(z.object({
    pageURL: z.string(),
    webformatURL: z.string(),
    largeImageURL: z.string().optional(),
    tags: z.string().optional(),
    user: z.string().optional(),
  }).passthrough()).optional().default([]),
}).passthrough();

export function leerRespuestaPixabay(json: unknown): ImagenLibre[] {
  const lectura = RespuestaPixabay.safeParse(json);
  if (!lectura.success) return [];
  const imagenes: ImagenLibre[] = [];
  for (const h of lectura.data.hits) {
    if (!esUrlPublica(h.webformatURL) || !esUrlPublica(h.pageURL)) continue;
    imagenes.push({
      imagen_url: h.webformatURL,
      descarga_url: h.largeImageURL && esUrlPublica(h.largeImageURL) ? h.largeImageURL : undefined,
      pagina_url: h.pageURL,
      pagina_titulo: (h.tags ?? '').slice(0, 200),
      dominio: dominioDe(h.pageURL),
      licencia: LICENCIA_DE_PIXABAY,
      autor: (h.user ?? '').slice(0, 120),
    });
  }
  return imagenes;
}

/** La consulta tal como se guarda en la caché de Pixabay: en minúsculas y sin espacios de más. */
export function consultaParaCache(consulta: string): string {
  return consulta.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 100);
}

export async function buscarEnPixabay(
  consulta: string,
  opciones: { clave: string; fetch?: typeof fetch; esperaMs?: number },
): Promise<ImagenLibre[]> {
  const pedir = opciones.fetch ?? fetch;
  const url = new URL(URL_PIXABAY);
  url.searchParams.set('key', opciones.clave);
  url.searchParams.set('q', consultaParaCache(consulta));
  url.searchParams.set('lang', 'es');
  url.searchParams.set('image_type', 'photo');
  url.searchParams.set('safesearch', 'true');
  url.searchParams.set('per_page', '10');
  let respuesta: Response;
  try {
    respuesta = await pedir(url.toString(), { signal: AbortSignal.timeout(opciones.esperaMs ?? ESPERA_DE_FOTOS_LIBRES_MS) });
  } catch (e) {
    const nombre = (e as Error)?.name;
    if (nombre === 'TimeoutError' || nombre === 'AbortError') throw new Error('Pixabay tardó demasiado en responder');
    throw e;
  }
  if (!respuesta.ok) {
    throw new Error(respuesta.status === 400 || respuesta.status === 401
      ? 'la clave de Pixabay no es válida'
      : respuesta.status === 429 ? 'Pixabay recibió demasiados pedidos seguidos' : `Pixabay respondió ${respuesta.status}`);
  }
  return leerRespuestaPixabay(await respuesta.json());
}

/** Openverse no pide clave; se le pide solo lo que se puede usar para vender y retocar. */
export const URL_OPENVERSE = 'https://api.openverse.org/v1/images/';

const RespuestaOpenverse = z.object({
  results: z.array(z.object({
    url: z.string(),
    foreign_landing_url: z.string().nullish(),
    title: z.string().nullish(),
    creator: z.string().nullish(),
    license: z.string(),
    license_version: z.string().nullish(),
  }).passthrough()).optional().default([]),
}).passthrough();

/** "by" y "4.0" → "CC BY 4.0"; "cc0" → "CC0, dominio público". */
export function nombreDeLicencia(licencia: string, version?: string | null): string {
  const codigo = licencia.trim().toLowerCase();
  if (codigo === 'cc0') return 'CC0, dominio público';
  if (codigo === 'pdm') return 'Dominio público';
  return `CC ${codigo.toUpperCase()}${version ? ` ${version}` : ''}`.slice(0, 120);
}

export function leerRespuestaOpenverse(json: unknown): ImagenLibre[] {
  const lectura = RespuestaOpenverse.safeParse(json);
  if (!lectura.success) return [];
  const imagenes: ImagenLibre[] = [];
  for (const r of lectura.data.results) {
    if (!esUrlPublica(r.url) || !pareceFotoDeProducto(r.url)) continue;
    const pagina = r.foreign_landing_url && esUrlPublica(r.foreign_landing_url) ? r.foreign_landing_url : r.url;
    imagenes.push({
      imagen_url: r.url,
      pagina_url: pagina,
      pagina_titulo: (r.title ?? '').slice(0, 200),
      dominio: dominioDe(pagina),
      licencia: nombreDeLicencia(r.license, r.license_version),
      autor: (r.creator ?? '').slice(0, 120),
    });
  }
  return imagenes;
}

export async function buscarEnOpenverse(
  consulta: string,
  opciones: { fetch?: typeof fetch; esperaMs?: number } = {},
): Promise<ImagenLibre[]> {
  const pedir = opciones.fetch ?? fetch;
  const url = new URL(URL_OPENVERSE);
  url.searchParams.set('q', consulta.slice(0, 200));
  url.searchParams.set('page_size', '10');
  url.searchParams.set('license_type', 'commercial,modification');
  url.searchParams.set('mature', 'false');
  let respuesta: Response;
  try {
    respuesta = await pedir(url.toString(), {
      signal: AbortSignal.timeout(opciones.esperaMs ?? ESPERA_DE_FOTOS_LIBRES_MS),
      headers: { 'user-agent': AGENTE_DE_USUARIO, accept: 'application/json' },
    });
  } catch (e) {
    const nombre = (e as Error)?.name;
    if (nombre === 'TimeoutError' || nombre === 'AbortError') throw new Error('Openverse tardó demasiado en responder');
    throw e;
  }
  if (!respuesta.ok) {
    throw new Error(respuesta.status === 429 ? 'Openverse recibió demasiados pedidos seguidos' : `Openverse respondió ${respuesta.status}`);
  }
  return leerRespuestaOpenverse(await respuesta.json());
}

/** Junta listas de fotos sin repetir la misma imagen; se queda con la primera que aparece. */
export function combinarImagenes<T extends ImagenDeBusqueda>(...listas: T[][]): T[] {
  const vistas = new Set<string>();
  const juntas: T[] = [];
  for (const lista of listas) {
    for (const imagen of lista) {
      const clave = imagen.imagen_url.trim();
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      juntas.push(imagen);
    }
  }
  return juntas;
}

// ---------------------------------------------------------------------------
// Elegir la página y las fotos
// ---------------------------------------------------------------------------

/** Tiendas y redes: no son el sitio de la marca. Sus fotos son de otro vendedor. */
export const SITIOS_QUE_NO_SON_DE_LA_MARCA = [
  'mercadolibre', 'amazon', 'aliexpress', 'alibaba', 'ebay', 'temu', 'shein', 'falabella', 'ripley', 'linio',
  'plazavea', 'oechsle', 'promart', 'sodimac', 'hiraoka', 'coolbox', 'walmart', 'bestbuy', 'carrefour', 'exito',
  'facebook', 'instagram', 'tiktok', 'youtube', 'pinterest', 'twitter', 'x.com', 'wikipedia', 'reddit',
];

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** La primera palabra de "Samsung Galaxy A15" → "samsung", para reconocer el sitio de la marca. */
export function palabraDeMarca(marcaModelo: string | undefined | null): string | null {
  const palabra = sinTildes(marcaModelo ?? '').split(/[^a-z0-9]+/).find((p) => p.length >= 3);
  return palabra ?? null;
}

export function esSitioDeTienda(dominio: string): boolean {
  return SITIOS_QUE_NO_SON_DE_LA_MARCA.some((tienda) => dominio.includes(tienda));
}

export function esSitioDeLaMarca(dominio: string, marcaModelo: string | undefined | null): boolean {
  const marca = palabraDeMarca(marcaModelo);
  if (!marca || esSitioDeTienda(dominio)) return false;
  return dominio.split('.').some((parte) => parte.includes(marca));
}

/** La página del producto en el sitio de la marca; si no hay, ninguna (no se leen tiendas). */
export function elegirPagina(paginas: ResultadoWeb[], marcaModelo: string | undefined | null): ResultadoWeb | null {
  return paginas.find((p) => esSitioDeLaMarca(p.dominio, marcaModelo)) ?? null;
}

/**
 * Las fotos para proponer al dueño: primero las de la página que dio el dueño
 * o del sitio de la marca; luego las de otros sitios que no son tiendas. Sin
 * repetir y como mucho 6.
 */
export function ordenarImagenes(
  candidatas: ImagenCandidata[],
  maximo = IMAGENES_MAXIMAS,
  opciones: { conTiendas?: boolean } = {},
): ImagenCandidata[] {
  const vistas = new Set<string>();
  const unicas = candidatas.filter((c) => {
    if (vistas.has(c.imagen_url) || (!opciones.conTiendas && esSitioDeTienda(c.dominio))) return false;
    vistas.add(c.imagen_url);
    return true;
  });
  return [...unicas.filter((c) => c.de_la_marca), ...unicas.filter((c) => !c.de_la_marca)].slice(0, maximo);
}

// ---------------------------------------------------------------------------
// Lo que dice la página: el modelo lo resume en características
// ---------------------------------------------------------------------------

export const EntradaBuscador = z.object({
  negocio: z.object({ rubro: z.string() }),
  producto: z.object({
    nombre: z.string(),
    marca_modelo: z.string().optional(),
    descripcion: z.string().optional(),
  }),
  pagina: z.object({
    url: z.string(),
    dominio: z.string(),
    titulo: z.string(),
    texto: z.string(),
    datos: z.string().nullable().optional(),
  }),
});
export type EntradaBuscador = z.infer<typeof EntradaBuscador>;

export const DatosDePagina = z.object({
  /** ¿La página habla de este mismo producto (misma marca y modelo)? */
  coincide: z.boolean(),
  motivo: z.string().trim().max(200).optional(),
  nombre_oficial: z.string().trim().max(120).optional(),
  caracteristicas: z.array(z.string().trim().min(2).max(140)).max(10).default([]),
});
export type DatosDePagina = z.infer<typeof DatosDePagina>;

export const SISTEMA_BUSCADOR = `Eres el Buscador de productos de Crearticulo. Te paso el texto de la página de un producto de marca (del sitio del fabricante o la que indicó el dueño del negocio) y los datos que dio el dueño. Sacas de la página los datos que le sirven a quien compra.

Respondes solo con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "coincide": <true si la página es del mismo producto: misma marca y modelo o versión>,
  "motivo": "<si no coincide, por qué, en una frase>",
  "nombre_oficial": "<el nombre del producto como lo escribe la página>",
  "caracteristicas": ["<dato concreto, corto, tomado de la página>"]
}

Reglas:
- Usa solo lo que dice la página. No agregues nada que sepas por tu cuenta ni nada que la página no diga.
- Hasta 10 características, las que más le interesan a quien compra: medidas, peso, capacidad, materiales, potencia, batería, compatibilidad, contenido de la caja, garantía del fabricante.
- Cada característica en una línea corta, con su unidad (por ejemplo "Pantalla de 6,5 pulgadas").
- No copies frases de publicidad ni precios ni promociones de la página.
- Si la página no es del mismo producto, pon "coincide": false, explica el motivo y deja la lista vacía.
- Escribe en español neutro, aunque la página esté en otro idioma.`;

export function mensajeBuscador(entrada: EntradaBuscador): string {
  return [
    `Rubro del negocio: ${entrada.negocio.rubro}`,
    `Producto según el dueño: ${entrada.producto.nombre}`,
    entrada.producto.marca_modelo ? `Marca y modelo según el dueño: ${entrada.producto.marca_modelo}` : '',
    entrada.producto.descripcion ? `Descripción del dueño: ${entrada.producto.descripcion}` : '',
    `Página: ${entrada.pagina.url}`,
    `Título de la página: ${entrada.pagina.titulo}`,
    entrada.pagina.datos ? `Datos de producto que publica la página:\n${entrada.pagina.datos}` : '',
    `Texto de la página:\n${entrada.pagina.texto}`,
  ].filter(Boolean).join('\n\n');
}

export async function leerDatosDePagina(entradaSinValidar: unknown, cliente: ClienteModelo) {
  const lectura = EntradaBuscador.safeParse(entradaSinValidar);
  if (!lectura.success) {
    throw new ErrorDeAgente('entrada_invalida', 'La entrada del Buscador no es válida', describirErrores(lectura.error));
  }
  const { datos, llamadas } = await pedirJsonValido(
    cliente,
    { sistema: SISTEMA_BUSCADOR, mensaje: mensajeBuscador(lectura.data), maxTokens: 900 },
    DatosDePagina,
    'El Buscador no pudo leer los datos de la página',
  );
  return { datos, llamadas };
}

// ---------------------------------------------------------------------------
// Lo que queda guardado en el paso
// ---------------------------------------------------------------------------

export const SalidaBuscador = z.object({
  fuente: z.object({ url: z.string(), dominio: z.string(), titulo: z.string().optional() }).nullable().default(null),
  nombre_oficial: z.string().optional(),
  caracteristicas: z.array(z.string()).default([]),
  imagenes: z.number().int().nonnegative().default(0),
  /** Por qué no se encontró nada, para mostrárselo al dueño. */
  motivo: z.string().optional(),
  llamadas: z.number().int().nonnegative().default(0),
  pedidos_de_busqueda: z.number().int().nonnegative().default(0),
});
export type SalidaBuscador = z.infer<typeof SalidaBuscador>;

/** Lo que el Redactor recibe del paso del Buscador, o null si no encontró datos. */
export function investigacionDelPaso(salida: unknown): InvestigacionParaRedactor | null {
  const lectura = SalidaBuscador.safeParse(salida ?? {});
  if (!lectura.success || !lectura.data.fuente || lectura.data.caracteristicas.length === 0) return null;
  return {
    fuente: lectura.data.fuente,
    nombre_oficial: lectura.data.nombre_oficial,
    caracteristicas: lectura.data.caracteristicas,
  };
}

/** Qué buscar: la marca y el modelo, y el nombre que le da el dueño, sin repetir palabras. */
export function consultaDeBusqueda(producto: { nombre: string; marca_modelo?: string | null }): string {
  const vistas = new Set<string>();
  return `${producto.marca_modelo ?? ''} ${producto.nombre}`
    .split(/\s+/)
    .filter((palabra) => {
      const clave = sinTildes(palabra);
      if (!clave || vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    })
    .join(' ')
    .slice(0, 200);
}

// ---------------------------------------------------------------------------
// HU de revisión: lo que el dueño decide sobre cada foto encontrada
// ---------------------------------------------------------------------------

export const ESTADOS_DE_IMAGEN_ENCONTRADA = ['propuesta', 'aprobada', 'descartada'] as const;
export type EstadoDeImagenEncontrada = (typeof ESTADOS_DE_IMAGEN_ENCONTRADA)[number];
export const DECISIONES_DE_IMAGEN_ENCONTRADA = ['usar', 'descartar'] as const;
export type DecisionDeImagenEncontrada = (typeof DECISIONES_DE_IMAGEN_ENCONTRADA)[number];

export interface ImagenEncontrada extends ImagenCandidata {
  id: string;
  producto_id: string;
  estado: EstadoDeImagenEncontrada;
  created_at: string;
}

/** Las fotos encontradas se deciden antes de que el Diseñador prepare las imágenes. */
export function imagenesEncontradasEditables(estado: { etapa: string; estado: string } | null): boolean {
  if (!estado || estado.estado === 'cancelada') return false;
  return estado.etapa === 'estructura' || estado.etapa === 'fichas';
}

export interface FotoDelProducto {
  id: string;
  ruta: string;
  tipo: string;
  procedencia?: string | null;
  aprobada?: boolean | null;
  created_at: string;
}

/**
 * La foto con la que se diseña la pieza y se arma el catálogo: la foto de la
 * marca que el dueño aprobó (la más reciente), o si no hay, la primera que
 * subió el dueño.
 */
export function fotoParaDisenar<T extends FotoDelProducto>(fotos: T[]): T | null {
  const porFecha = [...fotos].sort((a, b) => a.created_at.localeCompare(b.created_at));
  // La de internet o la creada con IA que el dueño eligió (la más reciente) gana a la suya.
  const deLaMarca = porFecha.filter((f) => f.tipo === 'ilustrativa' && (f.procedencia === 'internet' || f.procedencia === 'ia') && f.aprobada === true).at(-1);
  return deLaMarca ?? porFecha.find((f) => f.tipo === 'original') ?? null;
}

/** Lo que el dueño ve de cada búsqueda: de dónde salieron los datos, o por qué no se encontró nada. */
export interface ResultadoDeBusqueda {
  estado: 'buscando' | 'listo' | 'fallo';
  fuente: { url: string; dominio: string; titulo?: string } | null;
  motivo?: string;
}

/** producto_id → el último resultado del Buscador para ese producto. */
export function resultadosDeBusqueda(
  pasos: { agente: string; producto_id?: string | null; estado: string; salida?: unknown; created_at: string }[],
): Record<string, ResultadoDeBusqueda> {
  const resultado: Record<string, ResultadoDeBusqueda> = {};
  const delBuscador = pasos.filter((p) => p.agente === 'buscador' && p.producto_id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const paso of delBuscador) {
    const salida = SalidaBuscador.safeParse(paso.salida ?? {});
    resultado[paso.producto_id!] = paso.estado === 'listo' && salida.success
      ? { estado: 'listo', fuente: salida.data.fuente, motivo: salida.data.motivo }
      : { estado: paso.estado === 'fallo' ? 'fallo' : 'buscando', fuente: null };
  }
  return resultado;
}
