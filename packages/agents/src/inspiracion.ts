import { z } from 'zod';
import { CREDITOS_POR_BUSQUEDA, type ImagenDeBusqueda } from './buscador.ts';
import { costoDeTavily } from './costos.ts';
import { RecetaDeFlyer } from './referencia.ts';

/**
 * Inspiración de internet para el editor de flyers. Con el rubro del negocio
 * se buscan en Tavily los flyers mejor posicionados (los primeros resultados),
 * y Gemini, con la clave gratuita, lee solo su estructura: dónde va cada cosa,
 * qué fondo y adornos usa, cómo resalta el precio y el tipo de letra. De cada
 * flyer se guarda solo esa receta y el dominio de donde salió, como fuente:
 * nunca su imagen, sus textos, sus logos ni sus colores. El editor arma con la
 * receta un flyer propio, con la marca y los datos del negocio.
 *
 * Las recetas quedan guardadas por rubro durante 30 días: el segundo negocio
 * del mismo rubro las ve sin costo.
 */

/** Flyers que se leen por búsqueda: los primeros del ranking. */
export const FLYERS_POR_BUSQUEDA = 4;
/** Búsquedas por negocio y por día: cada una cuesta un crédito de Tavily. */
export const TOPE_DE_INSPIRACIONES_POR_DIA = 3;
/** Días que se guardan las recetas de un rubro antes de buscar otra vez. */
export const DIAS_DE_CACHE_DE_INSPIRACION = 30;
/** Lo que cuesta una búsqueda nueva, en dólares (la lectura con Gemini es gratis). */
export const COSTO_DE_INSPIRACION_USD = costoDeTavily(CREDITOS_POR_BUSQUEDA);

export const PedidoDeInspiracion = z.object({
  negocio_id: z.string().uuid(),
  /** false: solo devuelve lo guardado del rubro (sin costo); true: busca si no hay nada guardado. */
  buscar: z.boolean().default(false),
});
export type PedidoDeInspiracion = z.infer<typeof PedidoDeInspiracion>;

/** Una estructura sacada de un flyer de internet: la receta y de qué sitio salió. */
export const InspiracionWeb = z.object({
  receta: RecetaDeFlyer.omit({ descripcion: true }),
  /** El dominio de la página donde estaba el flyer, como fuente. */
  dominio: z.string().min(3).max(120),
  /** Su lugar en el ranking de la búsqueda (1 es el primero). */
  posicion: z.number().int().min(1).max(20),
});
export type InspiracionWeb = z.infer<typeof InspiracionWeb>;

export interface RespuestaDeInspiracion {
  inspiraciones: InspiracionWeb[];
  /** Ya estaban guardadas para el rubro: no costó nada. */
  guardadas: boolean;
  /** Si no hay nada guardado, lo que costaría buscar. */
  costo_usd: number;
  /** Búsquedas que le quedan hoy al negocio. */
  restantes: number;
}

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** La clave del rubro para guardar las recetas: minúsculas, sin tildes ni espacios de más. */
export function claveDeRubro(rubro: string): string {
  return sinTildes(rubro).replace(/\s+/g, ' ').trim();
}

/** Lo que se busca en Tavily: flyers publicitarios del rubro. */
export function consultaDeInspiracion(rubro: string): string {
  const limpio = rubro.replace(/\s+/g, ' ').trim().slice(0, 60);
  return `flyer publicitario ${limpio} diseño para redes sociales`;
}

/**
 * Las imágenes que se leen: en el orden del ranking, una por página (la
 * primera de cada resultado) y como mucho FLYERS_POR_BUSQUEDA.
 */
export function imagenesParaInspiracion(imagenes: ImagenDeBusqueda[], cuantas = FLYERS_POR_BUSQUEDA): (ImagenDeBusqueda & { posicion: number })[] {
  const paginas = [...new Set(imagenes.map((i) => i.pagina_url))];
  const elegidas: (ImagenDeBusqueda & { posicion: number })[] = [];
  for (const pagina of paginas) {
    const imagen = imagenes.find((i) => i.pagina_url === pagina);
    if (imagen) elegidas.push({ ...imagen, posicion: paginas.indexOf(pagina) + 1 });
    if (elegidas.length >= cuantas) break;
  }
  return elegidas;
}

/** Deja solo la estructura de una receta (sin la descripción del modelo). */
export function estructuraDeReceta(receta: RecetaDeFlyer): InspiracionWeb['receta'] {
  const { descripcion: _descripcion, ...estructura } = receta;
  return estructura;
}

/** Las inspiraciones guardadas que sirven, validadas; las demás se descartan. */
export function leerInspiraciones(dato: unknown): InspiracionWeb[] {
  if (!Array.isArray(dato)) return [];
  return dato.flatMap((d) => {
    const lectura = InspiracionWeb.safeParse(d);
    return lectura.success ? [lectura.data] : [];
  });
}

/** Las guardadas siguen sirviendo si tienen menos de DIAS_DE_CACHE_DE_INSPIRACION días. */
export function inspiracionVigente(guardadaEl: string | Date, ahora = new Date()): boolean {
  const desde = new Date(guardadaEl).getTime();
  return Number.isFinite(desde) && ahora.getTime() - desde < DIAS_DE_CACHE_DE_INSPIRACION * 24 * 60 * 60 * 1000;
}

export function quedanInspiraciones(hechasHoy: number): number {
  return Math.max(0, TOPE_DE_INSPIRACIONES_POR_DIA - hechasHoy);
}
