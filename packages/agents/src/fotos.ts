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
export const NOMBRE_MAXIMO_PARA_BUSCAR = 120;
export const NOTAS_MAXIMAS_PARA_BUSCAR = 1000;
/** Búsquedas por día y negocio para productos que todavía no están guardados (cada una gasta un crédito de Tavily). */
export const TOPE_DIARIO_PARA_NUEVOS = 10;

/** Una foto encontrada para un producto que todavía no está guardado. */
export const FotoParaNuevo = z.object({
  imagen_url: z.string().url().max(2000).refine((u) => u.startsWith('https://'), 'La foto debe venir de una dirección segura'),
  pagina_url: z.string().url().max(2000),
  pagina_titulo: z.string().max(300),
  dominio: z.string().max(253),
  de_la_marca: z.boolean().default(false),
  /** De dónde salió: Google (Serper), el buscador web (Tavily) o un banco de fotos libres. */
  fuente: z.enum(['tavily', 'serper', 'pixabay', 'openverse']).default('tavily'),
  /** La licencia que se le muestra al dueño; las de sitios web quedan como del sitio de origen. */
  licencia: z.string().max(120).default(''),
  autor: z.string().max(120).default(''),
  /** La versión grande para guardar (Pixabay); si falta, se guarda imagen_url. */
  descarga_url: z.string().url().max(2000).refine((u) => u.startsWith('https://'), 'La foto debe venir de una dirección segura').optional(),
});
export type FotoParaNuevo = z.infer<typeof FotoParaNuevo>;
export type FuenteDeFoto = FotoParaNuevo['fuente'];

/** Cómo se llama cada fuente para el dueño. */
export const NOMBRES_DE_FUENTE: Record<FuenteDeFoto, string> = {
  serper: 'Google',
  tavily: 'Web',
  pixabay: 'Pixabay',
  openverse: 'Openverse',
};

/** La licencia de una foto de un sitio web: no es libre, por eso el catálogo la marca como ilustrativa. */
export const LICENCIA_DEL_SITIO = 'Del sitio de origen';

/** Fuente y licencia en una línea corta: "Pixabay · Licencia de Pixabay". */
export function etiquetaDeFuente(foto: Pick<FotoParaNuevo, 'fuente' | 'licencia'>): string {
  return `${NOMBRES_DE_FUENTE[foto.fuente]} · ${foto.licencia || LICENCIA_DEL_SITIO}`;
}

/** Lugares que se guardan para fotos libres cuando también hay fotos que coinciden con el producto. */
export const FOTOS_LIBRES_RESERVADAS = 3;

/**
 * Primero las que coinciden con el producto (Google y el buscador web) y
 * después las fotos libres, sin repetir. Se guardan unos lugares para las
 * libres; si faltan de un lado, el otro llena el resto.
 */
export function ordenarFotosParaNuevo(
  coincidentes: FotoParaNuevo[],
  libres: FotoParaNuevo[],
  total = FOTOS_PARA_NUEVO,
): FotoParaNuevo[] {
  const vistas = new Set<string>();
  const unicas = (lista: FotoParaNuevo[]) => lista.filter((f) => {
    if (vistas.has(f.imagen_url)) return false;
    vistas.add(f.imagen_url);
    return true;
  });
  const primeras = unicas(coincidentes);
  const despues = unicas(libres);
  const paraLibres = Math.min(despues.length, FOTOS_LIBRES_RESERVADAS);
  const deCoincidentes = Math.min(primeras.length, total - paraLibres);
  const elegidasPrimero = primeras.slice(0, deCoincidentes);
  return [...elegidasPrimero, ...despues.slice(0, total - elegidasPrimero.length)];
}

/** Intercala dos listas (una de cada una), para que se vean fotos de los dos bancos. */
export function intercalar<T>(a: T[], b: T[]): T[] {
  const juntas: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) juntas.push(a[i]!);
    if (i < b.length) juntas.push(b[i]!);
  }
  return juntas;
}

/** Lo que responde la búsqueda de fotos para un producto nuevo. */
export interface ResultadoDeFotosParaNuevo {
  fotos: FotoParaNuevo[];
  consulta: string;
  /** Búsquedas que le quedan hoy al negocio para productos nuevos. */
  restantes: number;
}

/** Cuántas fotos se le muestran en el formulario. */
export const FOTOS_PARA_NUEVO = 9;

/** Cuántas fotos de internet puede elegir el dueño para un producto nuevo: la principal y las de su galería. */
export const FOTOS_DE_GALERIA = 4;

/**
 * Elegir o soltar una foto encontrada: la primera elegida es la principal (la
 * del mosaico, las escenas y el PDF); las demás van a la galería de la ficha.
 */
export function alternarFotoElegida<T extends { imagen_url: string }>(elegidas: T[], foto: T, maximo = FOTOS_DE_GALERIA): T[] {
  if (elegidas.some((f) => f.imagen_url === foto.imagen_url)) return elegidas.filter((f) => f.imagen_url !== foto.imagen_url);
  return elegidas.length >= maximo ? elegidas : [...elegidas, foto];
}

/**
 * Lo que se busca para un producto nuevo: lo que escribió el dueño en la
 * búsqueda, o el nombre con lo que contó de él (las primeras palabras, que es
 * donde suele decir qué es), y el rubro si no contó nada.
 */
export function consultaParaProductoNuevo(nombre: string, notas: string | null | undefined, rubro: string, escrita?: string | null): string {
  const propia = escrita?.trim();
  if (propia) return propia.slice(0, CONSULTA_MAXIMA);
  const base = nombre.trim().replace(/\s+/g, ' ');
  const detalle = (notas ?? '').trim().replace(/\s+/g, ' ');
  if (!detalle) return `${base} ${rubro}`.trim().slice(0, CONSULTA_MAXIMA);
  const espacio = CONSULTA_MAXIMA - base.length - 1;
  if (espacio < 12) return base.slice(0, CONSULTA_MAXIMA);
  // Se corta en una palabra entera.
  const recorte = detalle.length <= espacio ? detalle : detalle.slice(0, espacio).replace(/\s+\S*$/, '');
  return `${base} ${recorte}`.trim();
}

/** Cuántas búsquedas para productos nuevos le quedan hoy al negocio. */
export function busquedasParaNuevosDeHoy(hechas: number): number {
  return Math.max(0, TOPE_DIARIO_PARA_NUEVOS - hechas);
}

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
  /**
   * Fotos para un producto que el dueño todavía está escribiendo: se busca con
   * el nombre y lo que contó de él, y se devuelven sin guardar nada.
   */
  z.object({
    accion: z.literal('buscar_para_nuevo'),
    negocio_id: Id,
    nombre: z.string().trim().min(1, 'Escribe el nombre para buscar su foto').max(NOMBRE_MAXIMO_PARA_BUSCAR),
    notas: z.string().trim().max(NOTAS_MAXIMAS_PARA_BUSCAR).optional(),
    consulta: z.string().trim().max(CONSULTA_MAXIMA, `La búsqueda admite hasta ${CONSULTA_MAXIMA} caracteres`).optional(),
  }),
  /** La foto de internet que eligió en el formulario pasa a ser la del producto recién agregado. */
  z.object({ accion: z.literal('adoptar_encontrada'), negocio_id: Id, producto_id: Id, foto: FotoParaNuevo }),
  // Las otras fotos de internet que eligió al agregarlo: se ven en su ficha; la principal sigue siendo la de arriba.
  z.object({ accion: z.literal('adoptar_galeria'), negocio_id: Id, producto_id: Id, fotos: z.array(FotoParaNuevo).min(1).max(FOTOS_DE_GALERIA - 1) }),
  /** La imagen creada con IA en el formulario pasa a ser la foto del producto recién agregado. */
  z.object({ accion: z.literal('adoptar_escena'), negocio_id: Id, escena_id: Id }),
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
