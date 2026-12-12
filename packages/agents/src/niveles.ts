import { z } from 'zod';
import { precioPorImagen, type TamanoDeImagen } from './costos.ts';

/**
 * Nivel de detalle: qué modelo de Gemini genera las imágenes (escenas e
 * imágenes con IA). El dueño lo elige en el momento de generar cada imagen;
 * se recuerda el último que usó.
 *
 * Las fichas no tienen nivel: siempre se escriben con el mejor modelo del
 * nivel gratuito de la API de Gemini (FICHAS), con la clave gratuita (secreto
 * GEMINI_API_KEY_GRATIS, de un proyecto de Google sin facturación). Las
 * imágenes solo existen en el nivel pagado y usan la clave de pago
 * (GEMINI_API_KEY).
 *
 * Precios del nivel pagado, en dólares, leídos en la página de precios de
 * Google AI Studio el 2026-12-11. Un secreto MODELO_FICHAS o
 * MODELO_ESCENAS_<NIVEL> cambia el modelo sin tocar código (el precio
 * mostrado sigue siendo el de esta tabla).
 */
export const NIVELES_DE_DETALLE = ['rapido', 'detallado', 'maximo'] as const;
export const NivelDeDetalle = z.enum(NIVELES_DE_DETALLE);
export type NivelDeDetalle = z.infer<typeof NivelDeDetalle>;
export const NIVEL_POR_DEFECTO: NivelDeDetalle = 'detallado';

export const PRECIOS_REVISADOS_EL = '2026-12-11';

/** Cada producto puede tener hasta 3 escenas: cada una cuesta. */
export const TOPE_DE_ESCENAS = 3;

/**
 * El modelo de las fichas y los demás textos del catálogo: el más avanzado
 * del nivel gratuito. Sus precios solo cuentan si falta la clave gratuita.
 */
export const FICHAS = {
  modelo: 'gemini-4-hydrogen',
  usdEntradaPorMillon: 1.5,
  usdSalidaPorMillon: 7.5,
  gratis: true,
} as const;

export interface NivelDeModelos {
  nombre: string;
  descripcion: string;
  /**
   * tamano: el imageSize que se le pide a Gemini. null en un modelo que solo
   * hace 1K (no se manda). En Máximo se pide 2K porque Google cobra lo mismo
   * que 1K; subir Detallado a 2K cuesta más (ver costos.ts).
   */
  escenas: { modelo: string; usdPorImagen: number; tamano: TamanoDeImagen | null };
}

export const NIVELES: Record<NivelDeDetalle, NivelDeModelos> = {
  rapido: {
    nombre: 'Rápido',
    descripcion: 'Imágenes sencillas con el modelo más ligero.',
    escenas: { modelo: 'gemini-3.1-flash-lite-image', usdPorImagen: 0.0336, tamano: null },
  },
  detallado: {
    nombre: 'Detallado',
    descripcion: 'El equilibrio entre calidad y costo.',
    escenas: { modelo: 'gemini-3.1-flash-image', usdPorImagen: 0.067, tamano: '1K' },
  },
  maximo: {
    nombre: 'Máximo',
    descripcion: 'Imágenes con calidad de estudio.',
    escenas: { modelo: 'gemini-3-pro-image', usdPorImagen: 0.134, tamano: '2K' },
  },
};

/**
 * Lo que suele usar una ficha: las instrucciones y los datos del producto, y
 * la respuesta con lo que el modelo piensa antes de escribir.
 */
export const TOKENS_ESTIMADOS_POR_FICHA = { entrada: 2000, salida: 2500 } as const;

/** El costo de una ficha: 0 con la clave gratuita; si falta, el precio del nivel pagado. */
export function costoDeFicha(textosGratis = true): number {
  if (FICHAS.gratis && textosGratis) return 0;
  return (TOKENS_ESTIMADOS_POR_FICHA.entrada * FICHAS.usdEntradaPorMillon
    + TOKENS_ESTIMADOS_POR_FICHA.salida * FICHAS.usdSalidaPorMillon) / 1_000_000;
}

/** Lo que cuesta una escena del nivel; con otro tamaño, el precio de ese tamaño si lo conocemos. */
export function costoDeEscena(nivel: NivelDeDetalle, tamano?: TamanoDeImagen | null): number {
  const { modelo, usdPorImagen, tamano: delNivel } = NIVELES[nivel].escenas;
  if (tamano === undefined || tamano === delNivel) return usdPorImagen;
  return precioPorImagen(modelo, tamano) ?? usdPorImagen;
}

/** Un monto en dólares para mostrar al dueño: "US$ 0.07" o "menos de US$ 0.01". */
export function montoEnDolares(usd: number): string {
  if (usd > 0 && usd < 0.01) return 'menos de US$ 0.01';
  return `US$ ${usd.toFixed(2)}`;
}

/** Los modelos que se usan (el de las fichas y el de imágenes de cada nivel), sin repetir. */
export function modelosDeLosNiveles(niveles: Record<NivelDeDetalle, NivelDeModelos> = NIVELES, fichas: string = FICHAS.modelo): string[] {
  return [...new Set([fichas, ...NIVELES_DE_DETALLE.map((n) => niveles[n].escenas.modelo)])];
}

/** Qué niveles de imagen se pueden usar con los modelos que tiene la clave de pago. */
export type DisponibilidadDeNiveles = Record<NivelDeDetalle, { escenas: boolean }>;

export function disponibilidadDeNiveles(
  modelosDeImagen: Iterable<string>,
  niveles: Record<NivelDeDetalle, NivelDeModelos> = NIVELES,
): DisponibilidadDeNiveles {
  const deImagen = new Set([...modelosDeImagen].map((m) => m.replace(/^models\//, '')));
  return Object.fromEntries(NIVELES_DE_DETALLE.map((n) => [n, {
    escenas: deImagen.has(niveles[n].escenas.modelo),
  }])) as DisponibilidadDeNiveles;
}
