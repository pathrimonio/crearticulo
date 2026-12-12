import type { CatalogoExportable, ProductoExportable } from './exportable.ts';
import type { LineaDeContacto } from './contacto.ts';
import { hashtag } from './difusion.ts';

/**
 * US-CRE-22: exportar cada ficha y el catálogo entero en los formatos de cada
 * plataforma donde vende un negocio chico: Instagram, Facebook, su perfil de
 * Google Maps y el catálogo de WhatsApp Business. Cada formato tiene su medida
 * y su texto propio: Instagram lleva hashtags, Google Maps no; el catálogo de
 * WhatsApp pide nombre, precio, descripción y código.
 *
 * Medidas, según las guías oficiales (revisadas el 11 de diciembre de 2026):
 * - Instagram: fotos del feed entre 4:5 y 1.91:1, hasta 1440 px de ancho;
 *   historias en 9:16; carrusel de hasta 20; texto de hasta 2200 caracteres
 *   y 30 hashtags.
 * - Facebook: portada de página de 851 × 315 (sale al doble para que se vea nítida).
 * - Google (Perfil de Negocio): JPG o PNG de 10 KB a 5 MB, 720 × 720
 *   recomendado, y fotos que muestren la realidad, sin retoques fuertes.
 * - WhatsApp Business: cada artículo lleva nombre, precio, descripción,
 *   enlace, código y hasta 10 imágenes.
 */
export const PLATAFORMAS = ['instagram', 'facebook', 'maps', 'whatsapp'] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

export const NOMBRE_DE_PLATAFORMA: Record<Plataforma, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  maps: 'Google Maps',
  whatsapp: 'WhatsApp Business',
};

/**
 * Cómo se dibuja cada formato:
 * - anuncio: la pieza de venta, con nombre grande, datos clave, precio, logo,
 *   contactos y una llamada a la acción (como la que usan los negocios en su
 *   catálogo de WhatsApp);
 * - historia: lo mismo en vertical, dentro de la zona segura;
 * - limpia: solo el producto, cuadrado y sin textos encima;
 * - portada: la cabecera de la página de Facebook, con la marca y 3 productos;
 * - publicacion: la novedad u oferta del perfil de Google, apaisada.
 */
export type DibujoDeFormato = 'anuncio' | 'historia' | 'limpia' | 'portada' | 'publicacion';

export const FORMATOS_DE_PLATAFORMA = [
  'ig-post', 'ig-cuadrado', 'ig-historia', 'ig-carrusel',
  'fb-post', 'fb-historia', 'fb-portada', 'fb-tienda',
  'maps-producto', 'maps-publicacion',
  'wa-catalogo',
] as const;
export type FormatoDePlataforma = (typeof FORMATOS_DE_PLATAFORMA)[number];

export interface DatosDeFormato {
  plataforma: Plataforma;
  nombre: string;
  detalle: string;
  ancho: number;
  alto: number;
  dibujo: DibujoDeFormato;
  /** producto: una imagen por ficha. catalogo: una sola pieza (o un juego) para todo el catálogo. */
  ambito: 'producto' | 'catalogo';
  /** Carpeta dentro del .zip. */
  carpeta: string;
}

export const FORMATO_DE_PLATAFORMA: Record<FormatoDePlataforma, DatosDeFormato> = {
  'ig-post': { plataforma: 'instagram', nombre: 'Post vertical', detalle: '4:5, el que más ocupa en el feed. 1080 × 1350.', ancho: 1080, alto: 1350, dibujo: 'anuncio', ambito: 'producto', carpeta: 'instagram/posts' },
  'ig-cuadrado': { plataforma: 'instagram', nombre: 'Post cuadrado', detalle: '1:1. 1080 × 1080.', ancho: 1080, alto: 1080, dibujo: 'anuncio', ambito: 'producto', carpeta: 'instagram/cuadrados' },
  'ig-historia': { plataforma: 'instagram', nombre: 'Historia', detalle: '9:16, con lo importante lejos de los bordes. 1080 × 1920.', ancho: 1080, alto: 1920, dibujo: 'historia', ambito: 'producto', carpeta: 'instagram/historias' },
  'ig-carrusel': { plataforma: 'instagram', nombre: 'Carrusel del catálogo', detalle: 'Una lámina por producto, hasta 20 por carrusel. 1080 × 1350.', ancho: 1080, alto: 1350, dibujo: 'anuncio', ambito: 'catalogo', carpeta: 'instagram/carrusel' },
  'fb-post': { plataforma: 'facebook', nombre: 'Post', detalle: '4:5. 1080 × 1350.', ancho: 1080, alto: 1350, dibujo: 'anuncio', ambito: 'producto', carpeta: 'facebook/posts' },
  'fb-historia': { plataforma: 'facebook', nombre: 'Historia', detalle: '9:16. 1080 × 1920.', ancho: 1080, alto: 1920, dibujo: 'historia', ambito: 'producto', carpeta: 'facebook/historias' },
  'fb-portada': { plataforma: 'facebook', nombre: 'Portada de la página', detalle: 'La medida de 851 × 315, al doble para que se vea nítida. 1702 × 630.', ancho: 1702, alto: 630, dibujo: 'portada', ambito: 'catalogo', carpeta: 'facebook' },
  'fb-tienda': { plataforma: 'facebook', nombre: 'Foto para la tienda', detalle: 'Cuadrada y solo el producto, para el catálogo de Facebook e Instagram. 1080 × 1080.', ancho: 1080, alto: 1080, dibujo: 'limpia', ambito: 'producto', carpeta: 'facebook/tienda' },
  'maps-producto': { plataforma: 'maps', nombre: 'Foto de producto', detalle: 'Cuadrada y sin textos: Google pide fotos que muestren el producto real. 1080 × 1080.', ancho: 1080, alto: 1080, dibujo: 'limpia', ambito: 'producto', carpeta: 'google-maps/productos' },
  'maps-publicacion': { plataforma: 'maps', nombre: 'Novedad u oferta', detalle: 'Para las publicaciones de tu perfil. 1200 × 900.', ancho: 1200, alto: 900, dibujo: 'publicacion', ambito: 'producto', carpeta: 'google-maps/publicaciones' },
  'wa-catalogo': { plataforma: 'whatsapp', nombre: 'Imagen del catálogo', detalle: 'Cuadrada, con el nombre, el precio y cómo pedir. 1080 × 1080.', ancho: 1080, alto: 1080, dibujo: 'anuncio', ambito: 'producto', carpeta: 'whatsapp-catalogo' },
};

export function formatosDe(plataforma: Plataforma): FormatoDePlataforma[] {
  return FORMATOS_DE_PLATAFORMA.filter((f) => FORMATO_DE_PLATAFORMA[f].plataforma === plataforma);
}

/** El carrusel de Instagram admite hasta 20 láminas: con más productos salen varios carruseles. */
export const MAXIMO_DEL_CARRUSEL = 20;

export function partirEnCarruseles<T>(productos: T[], maximo = MAXIMO_DEL_CARRUSEL): T[][] {
  const grupos: T[][] = [];
  for (let i = 0; i < productos.length; i += maximo) grupos.push(productos.slice(i, i + maximo));
  return grupos;
}

// ---------------------------------------------------------------------------
// Estructuras: cómo se reparte la pieza de venta. El dueño califica cada una y
// las mejor calificadas en su rubro salen primero para los negocios nuevos.

export const ESTRUCTURAS = ['oferta', 'vibrante', 'editorial'] as const;
export type Estructura = (typeof ESTRUCTURAS)[number];

export const ESTRUCTURA: Record<Estructura, { nombre: string; detalle: string }> = {
  oferta: { nombre: 'Oferta', detalle: 'Fondo oscuro, nombre enorme, precio destacado y una franja con la llamada a la acción.' },
  vibrante: { nombre: 'Vibrante', detalle: 'Fondo del color de tu marca, el producto al centro y el precio en una etiqueta.' },
  editorial: { nombre: 'Editorial', detalle: 'Fondo claro, la foto grande y los datos ordenados, como una revista.' },
};

/** Solo el anuncio y la historia cambian de estructura; las demás tienen una sola forma. */
export function tieneEstructuras(formato: FormatoDePlataforma): boolean {
  const { dibujo } = FORMATO_DE_PLATAFORMA[formato];
  return dibujo === 'anuncio' || dibujo === 'historia' || dibujo === 'publicacion';
}

/** Lo que se pinta en la pieza de venta, ya adaptado: el nombre, 2 datos clave, el precio y la llamada. */
export interface TextosDePieza {
  titulo: string;
  datos: string[];
  precio: string;
  llamada: string;
}

/**
 * Los datos clave que van debajo del nombre, como "Cámara IP 2MP wifi ·
 * Memoria de 128 GB". Salen de las características de la ficha, sin repetir
 * el nombre y sin las de relleno que pone la plantilla de respaldo.
 */
export function datosClave(producto: Pick<ProductoExportable, 'nombre' | 'caracteristicas'>, maximo = 2): string[] {
  const nombre = normalizar(producto.nombre);
  return producto.caracteristicas
    .map((c) => c.trim().replace(/[.;]+$/, ''))
    .filter((c) => c.length > 0 && c.length <= 60)
    .filter((c) => !RELLENO.test(c) && normalizar(c) !== nombre)
    .slice(0, maximo);
}

const RELLENO = /^(ofrecido por|en la secci[oó]n|producto de |servicio de )/i;

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Llamadas a la acción que no prometen nada que el dueño no haya dicho (nada de "últimas unidades"). */
export const LLAMADAS = ['pidelo', 'contactanos', 'consulta', 'reserva'] as const;
export type Llamada = (typeof LLAMADAS)[number];

export const TEXTO_DE_LLAMADA: Record<Llamada, string> = {
  pidelo: '¡Pídelo por WhatsApp!',
  contactanos: 'Contáctanos',
  consulta: 'Consulta disponibilidad',
  reserva: 'Reserva tu cita',
};

export const LARGO_DE_LLAMADA = 40;

export function llamadaPorDefecto(tipo: ProductoExportable['tipo'], contacto: LineaDeContacto[]): Llamada {
  if (tipo === 'servicio') return 'reserva';
  return contacto.some((l) => l.red === 'whatsapp') ? 'pidelo' : 'contactanos';
}

/** La llamada que va en la pieza: la frase propia del dueño si escribió una, o la elegida. */
export function textoDeLlamada(eleccion: Llamada | null | undefined, propia: string | null | undefined, tipo: ProductoExportable['tipo'], contacto: LineaDeContacto[]): string {
  const limpia = (propia ?? '').replace(/\s+/g, ' ').trim().slice(0, LARGO_DE_LLAMADA);
  if (limpia) return limpia;
  return TEXTO_DE_LLAMADA[eleccion ?? llamadaPorDefecto(tipo, contacto)];
}

export function textosDePieza(producto: ProductoExportable, llamada: string): TextosDePieza {
  return { titulo: producto.nombre, datos: datosClave(producto), precio: producto.precio_texto, llamada };
}

// ---------------------------------------------------------------------------
// Textos por plataforma.

export interface CampoDePlataforma {
  etiqueta: string;
  valor: string;
}

export interface TextoDePlataforma {
  /** Los campos que se llenan en la plataforma (catálogo de WhatsApp, producto de Google, tienda de Facebook). */
  campos: CampoDePlataforma[];
  /** El texto para publicar junto a la imagen, si la plataforma lo usa. */
  publicacion: string | null;
}

export interface ContextoDeTexto {
  negocio: Pick<CatalogoExportable['negocio'], 'nombre' | 'rubro' | 'moneda' | 'contacto'>;
  /** "00001": el código del artículo, por su orden en el catálogo. */
  codigo: string;
  llamada: string;
  direccion?: string | null;
}

/** Límites de cada campo. Si el texto es más largo, se corta en una palabra y termina con "…". */
export const LIMITES = {
  instagram: 2200,
  hashtagsInstagram: 30,
  hashtagsFacebook: 5,
  nombreGoogle: 58,
  descripcionGoogle: 1000,
  publicacionGoogle: 1500,
} as const;

export function cortar(texto: string, maximo: number): string {
  const limpio = texto.trim();
  if (limpio.length <= maximo) return limpio;
  const corte = limpio.slice(0, maximo - 1);
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > maximo * 0.6 ? corte.slice(0, espacio) : corte).replace(/[\s,.;:]+$/, '')}…`;
}

export function codigoDeArticulo(indice: number): string {
  return String(indice + 1).padStart(5, '0');
}

/** "65.00 PEN": así piden el precio los catálogos de Facebook. Sin precio, vacío. */
export function precioParaCatalogo(precio: number | null, moneda: string): string {
  return precio === null || Number.isNaN(precio) ? '' : `${precio.toFixed(2)} ${moneda}`;
}

function sinHashtags(texto: string): string {
  return texto.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '').replace(/[ \t]+\n/g, '\n').replace(/\s{2,}/g, ' ').trim();
}

function hashtagsDe(producto: ProductoExportable, negocio: ContextoDeTexto['negocio'], maximo: number): string[] {
  const fuentes = [
    ...producto.tags.map((t) => t.replace(/^#/, '')),
    producto.nombre,
    producto.seccion,
    negocio.rubro,
    negocio.nombre,
  ];
  return [...new Set(fuentes.map(hashtag).filter(Boolean))].slice(0, maximo);
}

function lineaDeContacto(contacto: LineaDeContacto[]): string {
  return contacto.slice(0, 3).map((l) => (l.red === 'web' ? l.texto : `${l.etiqueta} ${l.texto}`)).join(' · ');
}

function descripcionCompleta(producto: ProductoExportable, maximoDatos = 3): string {
  const descripcion = sinHashtags(producto.descripcion);
  const datos = datosClave(producto, maximoDatos);
  return [descripcion, ...datos.map((d) => `• ${d}`)].filter(Boolean).join('\n');
}

export function textoParaPlataforma(plataforma: Plataforma, producto: ProductoExportable, c: ContextoDeTexto): TextoDePlataforma {
  const contacto = lineaDeContacto(c.negocio.contacto);
  const web = c.negocio.contacto.find((l) => l.red === 'web')?.texto ?? '';
  const precio = producto.precio_texto;
  const pedido = [c.llamada, contacto].filter(Boolean).join(' ');
  const direccion = (c.direccion ?? '').trim();
  switch (plataforma) {
    case 'instagram': {
      const etiquetas = hashtagsDe(producto, c.negocio, LIMITES.hashtagsInstagram).join(' ');
      const cuerpo = [producto.nombre, descripcionCompleta(producto), `Precio: ${precio}`, pedido, direccion && `Estamos en ${direccion}`]
        .filter(Boolean).join('\n\n');
      // Los hashtags siempre entran: se corta el cuerpo, no las etiquetas.
      const publicacion = `${cortar(cuerpo, LIMITES.instagram - etiquetas.length - 2)}\n\n${etiquetas}`.trim();
      return { campos: [], publicacion };
    }
    case 'facebook': {
      const etiquetas = hashtagsDe(producto, c.negocio, LIMITES.hashtagsFacebook).join(' ');
      const publicacion = [producto.nombre, sinHashtags(producto.descripcion), `Precio: ${precio}`, pedido, direccion && `Estamos en ${direccion}`, etiquetas]
        .filter(Boolean).join('\n\n');
      return {
        campos: [
          { etiqueta: 'Título', valor: producto.nombre },
          { etiqueta: 'Descripción', valor: descripcionCompleta(producto) },
          { etiqueta: 'Precio', valor: precioParaCatalogo(producto.precio, c.negocio.moneda) || precio },
          ...(web ? [{ etiqueta: 'Enlace', valor: web }] : []),
          { etiqueta: 'Código', valor: c.codigo },
        ],
        publicacion,
      };
    }
    case 'maps': {
      const boton = c.negocio.contacto.some((l) => l.red === 'whatsapp') ? 'Llamar' : web ? 'Más información' : 'Llamar';
      const publicacion = cortar([producto.nombre, sinHashtags(producto.descripcion), `Precio: ${precio}`, pedido].filter(Boolean).join('\n\n'), LIMITES.publicacionGoogle);
      return {
        campos: [
          { etiqueta: 'Nombre del producto', valor: cortar(producto.nombre, LIMITES.nombreGoogle) },
          { etiqueta: 'Categoría', valor: producto.seccion },
          { etiqueta: 'Precio', valor: precio },
          { etiqueta: 'Descripción', valor: cortar(descripcionCompleta(producto), LIMITES.descripcionGoogle) },
          { etiqueta: 'Botón de la publicación', valor: boton },
        ],
        publicacion,
      };
    }
    case 'whatsapp':
      return {
        campos: [
          { etiqueta: 'Nombre', valor: producto.nombre },
          { etiqueta: 'Precio', valor: precioParaCatalogo(producto.precio, c.negocio.moneda) || precio },
          { etiqueta: 'Descripción', valor: [descripcionCompleta(producto), direccion && `Estamos en ${direccion}`].filter(Boolean).join('\n') },
          ...(web ? [{ etiqueta: 'Enlace', valor: web }] : []),
          { etiqueta: 'Código', valor: c.codigo },
        ],
        publicacion: null,
      };
  }
}

/** Todo el texto de una plataforma en un .txt, producto por producto, para copiar al cargar el catálogo. */
export function textosDelCatalogo(plataforma: Plataforma, productos: ProductoExportable[], contexto: (p: ProductoExportable, i: number) => ContextoDeTexto): string {
  return productos.map((p, i) => {
    const { campos, publicacion } = textoParaPlataforma(plataforma, p, contexto(p, i));
    const partes = [
      `${codigoDeArticulo(i)} · ${p.nombre}`,
      ...campos.map((campo) => `${campo.etiqueta}: ${campo.valor}`),
      publicacion ? `Texto para publicar:\n${publicacion}` : '',
    ];
    return partes.filter(Boolean).join('\n');
  }).join('\n\n---\n\n');
}

// ---------------------------------------------------------------------------
// Calificaciones: qué tan convincente le parece al dueño cada pieza para vender.

export type Puntaje = 1 | 2 | 3 | 4 | 5;

export interface CalificacionDePieza {
  /** null: una pieza del catálogo entero (portada, carrusel). */
  producto_id: string | null;
  formato: FormatoDePlataforma;
  estructura: Estructura;
  puntaje: Puntaje;
}

/** Lo que se sabe del rubro: promedios de varios negocios, sin decir cuáles. */
export interface EstructuraDelRubro {
  formato: string;
  estructura: Estructura;
  promedio: number;
  votos: number;
}

export type MotivoDeEstructura = 'tuyas' | 'rubro' | 'inicial';

/** Para una estructura con pocas notas el promedio engaña: se mezcla con un 3 neutral. */
function promedioPrudente(suma: number, votos: number, peso = 2): number {
  return (suma + 3 * peso) / (votos + peso);
}

/**
 * Automejora: qué estructura sale primero para un formato. Primero manda lo
 * que el propio dueño calificó (si le gustó la "Oferta", sigue saliendo);
 * si todavía no calificó, la mejor de su rubro según otros negocios; y si
 * nadie del rubro calificó, la inicial.
 */
export function estructuraSugerida(
  formato: FormatoDePlataforma,
  propias: Pick<CalificacionDePieza, 'formato' | 'estructura' | 'puntaje'>[],
  delRubro: EstructuraDelRubro[],
  inicial: Estructura = 'oferta',
): { estructura: Estructura; motivo: MotivoDeEstructura } {
  const mias = propias.filter((c) => c.formato === formato);
  if (mias.length > 0) {
    const porEstructura = new Map<Estructura, { suma: number; votos: number }>();
    for (const c of mias) {
      const actual = porEstructura.get(c.estructura) ?? { suma: 0, votos: 0 };
      porEstructura.set(c.estructura, { suma: actual.suma + c.puntaje, votos: actual.votos + 1 });
    }
    const mejor = [...porEstructura.entries()]
      .map(([estructura, { suma, votos }]) => ({ estructura, nota: promedioPrudente(suma, votos) }))
      .sort((a, b) => b.nota - a.nota || ESTRUCTURAS.indexOf(a.estructura) - ESTRUCTURAS.indexOf(b.estructura))[0]!;
    // Si lo único que calificó le pareció poco convincente, se prueba la siguiente.
    if (mejor.nota >= 3) return { estructura: mejor.estructura, motivo: 'tuyas' };
    const probadas = new Set(porEstructura.keys());
    const siguiente = ESTRUCTURAS.find((e) => !probadas.has(e));
    if (siguiente) return { estructura: siguiente, motivo: 'tuyas' };
    return { estructura: mejor.estructura, motivo: 'tuyas' };
  }
  const delFormato = delRubro.filter((r) => r.formato === formato && ESTRUCTURAS.includes(r.estructura));
  if (delFormato.length > 0) {
    const mejor = delFormato
      .map((r) => ({ estructura: r.estructura, nota: promedioPrudente(r.promedio * r.votos, r.votos) }))
      .sort((a, b) => b.nota - a.nota)[0]!;
    return { estructura: mejor.estructura, motivo: 'rubro' };
  }
  return { estructura: inicial, motivo: 'inicial' };
}

/** La estructura inicial según cómo vende el rubro (ver la presentación de la marca). */
export function estructuraInicial(estiloDePresentacion: string | null | undefined): Estructura {
  if (estiloDePresentacion === 'editorial' || estiloDePresentacion === 'tecnico') return 'editorial';
  if (estiloDePresentacion === 'cercano') return 'vibrante';
  return 'oferta';
}
