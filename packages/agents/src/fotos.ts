import { z } from 'zod';
import {
  consultaDeBusqueda,
  esSitioDeLaMarca,
  type ImagenCandidata,
  type ImagenDeBusqueda,
  ordenarImagenes,
} from './buscador.ts';

/**
 * Fotos para productos guardados sin imagen. El dueño adjunta una imagen:
 * sube la suya, busca en internet (Tavily, como el Buscador) o la crea con IA.
 * Con la elegida se arma la imagen de catálogo con la marca del negocio.
 */

/**
 * Búsquedas por producto que traen fotos: cada una gasta un crédito de Tavily.
 * Una búsqueda que no trae ninguna foto queda anotada en costos_api (con
 * imagenes = 0) pero no se descuenta de las 3 del dueño.
 */
export const TOPE_DE_BUSQUEDAS_DE_FOTOS = 3;
/** Tope de pedidos a Tavily por producto, contando los que no trajeron fotos, para que el gasto tenga techo. */
export const TOPE_DE_INTENTOS_DE_FOTOS = 6;
export const CONSULTA_MAXIMA = 120;
/** Formatos que el Diseñador y las escenas pueden leer. */
export const FORMATOS_DE_FOTO_SUBIDA = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const TAMANO_MAXIMO_DE_FOTO = 10 * 1024 * 1024;

const Id = z.string().uuid();
export const PedidoDeFotos = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('buscar'),
    negocio_id: Id,
    producto_id: Id,
    consulta: z.string().trim().max(CONSULTA_MAXIMA, `La búsqueda admite hasta ${CONSULTA_MAXIMA} caracteres`).optional(),
  }),
  z.object({ accion: z.literal('usar'), negocio_id: Id, imagen_id: Id }),
  z.object({ accion: z.literal('foto_lista'), negocio_id: Id, producto_id: Id }),
  /** Usar como foto del producto una imagen que creó con IA. */
  z.object({ accion: z.literal('usar_escena'), negocio_id: Id, escena_id: Id }),
]);
export type PedidoDeFotos = z.infer<typeof PedidoDeFotos>;

/** Lo que pasa con la imagen de catálogo cuando el producto recibe una foto. */
export type ResultadoDeFoto =
  /** El Diseñador todavía no llegó a este producto: la usará cuando llegue. */
  | 'la_usara_el_disenador'
  /** En la revisión de imágenes: el Diseñador prepara otra con la foto nueva. */
  | 'rehaciendo'
  /** Con las imágenes ya aprobadas: la foto entra al catálogo con la plantilla de la marca. */
  | 'lista';

const ANTES_DEL_DISENADOR = new Set(['marca', 'aprobacion_marca', 'estructura', 'fichas', 'imagenes']);

/** Qué hacer con la foto nueva según la etapa del catálogo. null: no se puede (cancelado o sin catálogo). */
export function queHacerConFotoNueva(ejecucion: { etapa: string; estado: string } | null): ResultadoDeFoto | null {
  if (!ejecucion || ejecucion.estado === 'cancelada') return null;
  if (ANTES_DEL_DISENADOR.has(ejecucion.etapa)) return 'la_usara_el_disenador';
  if (ejecucion.etapa === 'revision_imagenes') return 'rehaciendo';
  return 'lista';
}

/** Lo que se le dice al dueño después de elegir o subir la foto. */
export const MENSAJE_DE_FOTO: Record<ResultadoDeFoto, string> = {
  la_usara_el_disenador: 'Listo. El Diseñador usará esta foto para la imagen de catálogo.',
  rehaciendo: 'Listo. El Diseñador está preparando la imagen de catálogo con esta foto.',
  lista: 'Listo. La foto ya está en tu catálogo con los colores de tu marca.',
};

/** El comentario que recibe el Diseñador al rehacer la imagen con la foto nueva. */
export const COMENTARIO_DE_FOTO_NUEVA = 'El dueño agregó una foto del producto: prepara la imagen de catálogo con ella.';

/** Lo que se busca si el dueño no escribe nada: marca y modelo o nombre, y el rubro. */
export function consultaDeFotos(
  producto: { nombre: string; marca_modelo?: string | null; es_comercial?: boolean },
  rubro: string,
  escrita?: string | null,
): string {
  const propia = escrita?.trim();
  if (propia) return propia.slice(0, CONSULTA_MAXIMA);
  const base = consultaDeBusqueda(producto);
  return (producto.es_comercial && producto.marca_modelo ? base : `${base} ${rubro}`).trim().slice(0, CONSULTA_MAXIMA);
}

export function quedanBusquedas(hechas: number): number {
  return Math.max(0, TOPE_DE_BUSQUEDAS_DE_FOTOS - hechas);
}

/** Una búsqueda anotada en costos_api se descuenta si trajo fotos (o si es de antes de anotar cuántas trajo). */
export function busquedaDescontada(fila: { imagenes?: number | null }): boolean {
  return fila.imagenes !== 0;
}

/** Cuántas búsquedas le quedan al dueño, con lo anotado en costos_api para ese producto. */
export function busquedasDisponibles(filas: { imagenes?: number | null }[]): { hechas: number; restantes: number } {
  const hechas = filas.filter(busquedaDescontada).length;
  const restantes = filas.length >= TOPE_DE_INTENTOS_DE_FOTOS ? 0 : quedanBusquedas(hechas);
  return { hechas, restantes };
}

/**
 * Las fotos que se le proponen al dueño, de mejor a peor: las que vienen con
 * su página y no son de tiendas; si no hay, las de tiendas (con su sitio a la
 * vista); si tampoco, las sueltas que Tavily trae sin página.
 */
export function fotosParaProponer(
  encontrado: { imagenes: ImagenDeBusqueda[]; sueltas?: ImagenDeBusqueda[] },
  marcaModelo: string | null | undefined,
): ImagenCandidata[] {
  const candidatas = (lista: ImagenDeBusqueda[]) => lista.map((imagen): ImagenCandidata => ({
    ...imagen, origen: 'buscador_web', de_la_marca: esSitioDeLaMarca(imagen.dominio, marcaModelo),
  }));
  const conPagina = candidatas(encontrado.imagenes);
  const sueltas = candidatas(encontrado.sueltas ?? []);
  for (const [lista, conTiendas] of [[conPagina, false], [conPagina, true], [sueltas, false], [sueltas, true]] as const) {
    const propuestas = ordenarImagenes(lista, undefined, { conTiendas });
    if (propuestas.length > 0) return propuestas;
  }
  return [];
}

/** Lo que responde la búsqueda de fotos. */
export interface ResultadoDeBusquedaDeFotos {
  encontradas: number;
  restantes: number;
  /** Lo que se buscó (la consulta escrita o la que se armó con el producto). */
  consulta?: string;
  /** Si se descontó de las búsquedas del dueño: solo las que trajeron fotos. */
  descontada?: boolean;
}

/** Lo que ve el dueño cuando la búsqueda no trajo ninguna foto. */
export function mensajeSinFotos(consulta: string, restantes: number): string {
  const otra = restantes > 0
    ? 'Prueba con otras palabras, por ejemplo la marca y el modelo, o sube tu foto.'
    : 'Sube tu foto o créala con IA.';
  return `No encontramos fotos de “${consulta}”. ${otra} Esta búsqueda no se descontó.`;
}

/** Revisa la foto que sube el dueño antes de mandarla. null si está bien. */
export function problemaDeFotoSubida(archivo: { type: string; size: number }): string | null {
  if (!(FORMATOS_DE_FOTO_SUBIDA as readonly string[]).includes(archivo.type)) return 'Sube una foto JPG, PNG o WEBP.';
  if (archivo.size > TAMANO_MAXIMO_DE_FOTO) return 'La foto pesa más de 10 MB. Prueba con una más liviana.';
  if (archivo.size === 0) return 'La foto está vacía.';
  return null;
}
