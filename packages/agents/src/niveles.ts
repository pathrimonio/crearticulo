import { z } from 'zod';

/**
 * Nivel de detalle: qué modelos de Gemini escriben las fichas y generan las
 * escenas. El dueño lo elige al crear su negocio y lo puede cambiar después;
 * vale para lo que se genere desde el cambio.
 *
 * Las fichas usan modelos que están en el nivel gratuito de la API de Gemini
 * y se escriben con la clave gratuita (secreto GEMINI_API_KEY_GRATIS, de un
 * proyecto de Google sin facturación). Las escenas solo existen en el nivel
 * pagado y usan la clave de pago (GEMINI_API_KEY).
 *
 * Precios del nivel pagado, en dólares, leídos en la página de precios de
 * Google AI Studio el 2026-12-11: los de las fichas solo cuentan si falta la
 * clave gratuita y los textos van con la de pago. Un secreto MODELO_FICHAS_<NIVEL> o MODELO_ESCENAS_<NIVEL>
 * cambia el modelo sin tocar código (el precio mostrado sigue siendo el de
 * esta tabla).
 */
export const NIVELES_DE_DETALLE = ['rapido', 'detallado', 'maximo'] as const;
export const NivelDeDetalle = z.enum(NIVELES_DE_DETALLE);
export type NivelDeDetalle = z.infer<typeof NivelDeDetalle>;
export const NIVEL_POR_DEFECTO: NivelDeDetalle = 'detallado';

export const PRECIOS_REVISADOS_EL = '2026-12-11';

/** Cada producto puede tener hasta 3 escenas: cada una cuesta. */
export const TOPE_DE_ESCENAS = 3;

export interface NivelDeModelos {
  nombre: string;
  descripcion: string;
  /** gratis: el modelo está en el nivel gratuito y se usa con la clave gratuita. */
  fichas: { modelo: string; usdEntradaPorMillon: number; usdSalidaPorMillon: number; gratis: boolean };
  escenas: { modelo: string; usdPorImagen: number };
}

export const NIVELES: Record<NivelDeDetalle, NivelDeModelos> = {
  rapido: {
    nombre: 'Rápido',
    descripcion: 'Fichas claras y breves con el modelo más ligero. Escenas sencillas.',
    fichas: { modelo: 'gemini-3.1-flash-lite', usdEntradaPorMillon: 0.25, usdSalidaPorMillon: 1.5, gratis: true },
    escenas: { modelo: 'gemini-3.1-flash-lite-image', usdPorImagen: 0.0336 },
  },
  detallado: {
    nombre: 'Detallado',
    descripcion: 'El equilibrio entre calidad y costo. Es el que se usaba hasta ahora para las fichas.',
    fichas: { modelo: 'gemini-3-flash-preview', usdEntradaPorMillon: 0.5, usdSalidaPorMillon: 3, gratis: true },
    escenas: { modelo: 'gemini-3.1-flash-image', usdPorImagen: 0.067 },
  },
  maximo: {
    nombre: 'Máximo',
    descripcion: 'Fichas más cuidadas con el modelo gratuito más avanzado y escenas de calidad de estudio.',
    fichas: { modelo: 'gemini-4-hydrogen', usdEntradaPorMillon: 1.5, usdSalidaPorMillon: 7.5, gratis: true },
    escenas: { modelo: 'gemini-3-pro-image', usdPorImagen: 0.134 },
  },
};

/**
 * Lo que suele usar una ficha: las instrucciones y los datos del producto, y
 * la respuesta con lo que el modelo piensa antes de escribir.
 */
export const TOKENS_ESTIMADOS_POR_FICHA = { entrada: 2000, salida: 2500 } as const;

/** El costo de una ficha: 0 con la clave gratuita; si falta, el precio del nivel pagado. */
export function costoDeFicha(nivel: NivelDeDetalle, textosGratis = true): number {
  const { fichas } = NIVELES[nivel];
  if (fichas.gratis && textosGratis) return 0;
  return (TOKENS_ESTIMADOS_POR_FICHA.entrada * fichas.usdEntradaPorMillon
    + TOKENS_ESTIMADOS_POR_FICHA.salida * fichas.usdSalidaPorMillon) / 1_000_000;
}

export function costoDeEscena(nivel: NivelDeDetalle): number {
  return NIVELES[nivel].escenas.usdPorImagen;
}

/** El costo estimado por producto: su ficha (gratis con la clave gratuita) y, si las pide, hasta 3 escenas. */
export function costoPorProducto(nivel: NivelDeDetalle, escenas = TOPE_DE_ESCENAS, textosGratis = true) {
  const ficha = costoDeFicha(nivel, textosGratis);
  const escena = costoDeEscena(nivel);
  return { ficha, escena, total: ficha + escena * Math.min(Math.max(escenas, 0), TOPE_DE_ESCENAS) };
}

/** Un monto en dólares para mostrar al dueño: "US$ 0.07" o "menos de US$ 0.01". */
export function montoEnDolares(usd: number): string {
  if (usd > 0 && usd < 0.01) return 'menos de US$ 0.01';
  return `US$ ${usd.toFixed(2)}`;
}

/** Los modelos que usa cada nivel, sin repetir, para preguntar si la clave los tiene. */
export function modelosDeLosNiveles(niveles: Record<NivelDeDetalle, NivelDeModelos> = NIVELES): string[] {
  return [...new Set(NIVELES_DE_DETALLE.flatMap((n) => [niveles[n].fichas.modelo, niveles[n].escenas.modelo]))];
}

/** Qué niveles se pueden usar con los modelos que las claves tienen. */
export type DisponibilidadDeNiveles = Record<NivelDeDetalle, { fichas: boolean; escenas: boolean }>;

/**
 * Las fichas se miran en los modelos de la clave de textos (la gratuita) y
 * las escenas en los de la clave de imágenes (la de pago). Con una sola
 * lista, las dos se miran en ella.
 */
export function disponibilidadDeNiveles(
  modelosDeTexto: Iterable<string>,
  niveles: Record<NivelDeDetalle, NivelDeModelos> = NIVELES,
  modelosDeImagen?: Iterable<string>,
): DisponibilidadDeNiveles {
  const limpiar = (lista: Iterable<string>) => new Set([...lista].map((m) => m.replace(/^models\//, '')));
  const deTexto = limpiar(modelosDeTexto);
  const deImagen = modelosDeImagen ? limpiar(modelosDeImagen) : deTexto;
  return Object.fromEntries(NIVELES_DE_DETALLE.map((n) => [n, {
    fichas: deTexto.has(niveles[n].fichas.modelo),
    escenas: deImagen.has(niveles[n].escenas.modelo),
  }])) as DisponibilidadDeNiveles;
}
