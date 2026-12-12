/**
 * Costos de las llamadas a APIs (Gemini y Tavily). Cada llamada que hace un
 * agente se anota con lo que usó (tokens, imágenes o créditos) y su costo en
 * dólares, para que el dueño vea cuánto cuesta su catálogo.
 *
 * Los textos van con la clave gratuita de Gemini (proyecto sin facturación)
 * y se anotan con costo 0 y gratuita = true; las imágenes van con la de pago.
 *
 * Precios del nivel pagado, en dólares, leídos el 2026-12-11:
 * - Gemini: página de precios de Google AI Studio (prompts de hasta 200 mil
 *   tokens; la salida incluye lo que el modelo piensa).
 * - Tavily: pago por uso, 0,008 por crédito. Tavily regala 1000 créditos al
 *   mes; el costo anotado no los descuenta.
 * - Serper, Pixabay y Openverse: gratis (créditos de regalo, clave gratis o
 *   sin clave); se anotan con costo 0 y gratuita = true, y se cuentan las
 *   búsquedas.
 *
 * Si Google responde con un modelo que no está en la tabla, se guardan los
 * tokens y el costo queda vacío: mejor "sin precio" que un número inventado.
 */
export const COSTOS_REVISADOS_EL = '2026-12-11';

export const SERVICIOS_DE_API = ['gemini', 'tavily', 'serper', 'pixabay', 'openverse'] as const;
export type ServicioDeApi = (typeof SERVICIOS_DE_API)[number];

export const TIPOS_DE_LLAMADA = ['texto', 'imagen', 'busqueda'] as const;
export type TipoDeLlamada = (typeof TIPOS_DE_LLAMADA)[number];

/** Lo que Gemini dice que usó una llamada. */
export interface UsoDeModelo {
  /** El modelo que respondió (Gemini lo dice en modelVersion; si no, el que se pidió). */
  modelo: string;
  tokens_entrada: number;
  /** Respuesta más lo que pensó: Google cobra los dos como salida. */
  tokens_salida: number;
  /** Hecha con la clave gratuita de Gemini (proyecto sin facturación): no cuesta. */
  gratuita?: boolean;
}

/**
 * El tamaño de la imagen que se le pide a Gemini (imageConfig.imageSize, con
 * la K en mayúscula). 1K es el de siempre: un cuadrado de 1024 px.
 */
export const TAMANOS_DE_IMAGEN = ['1K', '2K', '4K'] as const;
export type TamanoDeImagen = (typeof TAMANOS_DE_IMAGEN)[number];

/**
 * Precios por tamaño de imagen, en dólares, leídos en la página de precios de
 * Google AI Studio el 2026-12-12 (nivel pagado estándar).
 */
export const PRECIOS_DE_IMAGEN_REVISADOS_EL = '2026-12-12';

export interface PrecioDeModelo {
  /** Dólares por millón de tokens de entrada. */
  entrada: number;
  /** Dólares por millón de tokens de salida (texto). */
  salida: number;
  /** Dólares por imagen generada (1K), solo en modelos de imagen. */
  porImagen?: number;
  /** Dólares por imagen según su tamaño; un tamaño que falta es uno que el modelo no hace. */
  porTamano?: Partial<Record<TamanoDeImagen, number>>;
}

/**
 * Precios por modelo. Se busca por el comienzo del nombre, del más largo al
 * más corto, así "gemini-3-flash-preview" y "gemini-3-flash-preview-09-2026"
 * caen en "gemini-3-flash".
 */
export const PRECIOS_GEMINI: Record<string, PrecioDeModelo> = {
  'gemini-4-hydrogen': { entrada: 1.5, salida: 7.5 },
  'gemini-3.1-pro': { entrada: 2, salida: 12 },
  'gemini-3-pro-image': { entrada: 2, salida: 12, porImagen: 0.134, porTamano: { '1K': 0.134, '2K': 0.134, '4K': 0.24 } },
  'gemini-3.1-flash-lite-image': { entrada: 0.25, salida: 1.5, porImagen: 0.0336, porTamano: { '1K': 0.0336 } },
  'gemini-3.1-flash-image': { entrada: 0.5, salida: 3, porImagen: 0.067, porTamano: { '1K': 0.067, '2K': 0.101, '4K': 0.151 } },
  'gemini-3.1-flash-lite': { entrada: 0.25, salida: 1.5 },
  'gemini-3.5-flash-lite': { entrada: 0.3, salida: 2.5 },
  'gemini-3-flash': { entrada: 0.5, salida: 3 },
  'gemini-2.5-flash-image': { entrada: 0.3, salida: 2.5, porImagen: 0.039 },
  'gemini-2.5-flash-lite': { entrada: 0.1, salida: 0.4 },
};

export const USD_POR_CREDITO_TAVILY = 0.008;

const PREFIJOS = Object.keys(PRECIOS_GEMINI).sort((a, b) => b.length - a.length);

/** El precio de un modelo de Gemini, o null si no está en la tabla. */
export function precioDeGemini(modelo: string): PrecioDeModelo | null {
  const limpio = modelo.trim().replace(/^models\//, '').toLowerCase();
  const prefijo = PREFIJOS.find((p) => limpio === p || limpio.startsWith(`${p}-`));
  return prefijo ? PRECIOS_GEMINI[prefijo]! : null;
}

const redondear = (usd: number) => Math.round(usd * 1_000_000) / 1_000_000;

/** El costo de una llamada de texto a Gemini, o null si no conocemos el precio del modelo. */
export function costoDeTextoGemini(uso: UsoDeModelo): number | null {
  if (uso.gratuita) return 0;
  const precio = precioDeGemini(uso.modelo);
  if (!precio) return null;
  return redondear((uso.tokens_entrada * precio.entrada + uso.tokens_salida * precio.salida) / 1_000_000);
}

/** El precio de una imagen de ese modelo y ese tamaño (1K sin dato), o null si no lo conocemos. */
export function precioPorImagen(modelo: string, tamano?: TamanoDeImagen | null): number | null {
  const precio = precioDeGemini(modelo);
  if (!precio?.porImagen) return null;
  if (!tamano || tamano === '1K') return precio.porTamano?.['1K'] ?? precio.porImagen;
  return precio.porTamano?.[tamano] ?? null;
}

/**
 * El costo de generar imágenes con un modelo de imagen de Gemini: cada imagen
 * según su tamaño, más lo que se le mandó (instrucciones y foto de
 * referencia) y lo que pensó antes de dibujar, o null si no conocemos su precio.
 */
export function costoDeImagenGemini(
  modelo: string,
  imagenes: number,
  tokensEntrada = 0,
  tamano?: TamanoDeImagen | null,
  tokensPensados = 0,
): number | null {
  const precio = precioDeGemini(modelo);
  const porImagen = precioPorImagen(modelo, tamano);
  if (!precio || porImagen === null) return null;
  return redondear(imagenes * porImagen + (tokensEntrada * precio.entrada + tokensPensados * precio.salida) / 1_000_000);
}

export function costoDeTavily(creditos: number): number {
  return redondear(Math.max(creditos, 0) * USD_POR_CREDITO_TAVILY);
}

/** Lo que Gemini devuelve en usageMetadata. */
export interface MetadatosDeUso {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
}

/** El uso de una respuesta de Gemini, o null si no vino. */
export function usoDeRespuestaGemini(
  datos: { usageMetadata?: MetadatosDeUso; modelVersion?: string },
  modeloPedido: string,
): UsoDeModelo | null {
  const meta = datos.usageMetadata;
  if (!meta) return null;
  const entero = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
  return {
    modelo: (datos.modelVersion?.trim() || modeloPedido).replace(/^models\//, ''),
    tokens_entrada: entero(meta.promptTokenCount),
    tokens_salida: entero(meta.candidatesTokenCount) + entero(meta.thoughtsTokenCount),
  };
}

// ---------------------------------------------------------------------------
// Lo que ve el dueño
// ---------------------------------------------------------------------------

/** Una llamada anotada, como la lee la app. */
export interface CostoDeLlamada {
  agente: string;
  servicio: ServicioDeApi;
  tipo: TipoDeLlamada;
  modelo: string | null;
  costo_usd: number | null;
  /** Hecha con la clave gratuita de Gemini. */
  gratuita?: boolean;
  created_at: string;
}

export interface ResumenDeCostos {
  total_usd: number;
  llamadas: number;
  /** Llamadas cuyo modelo no tiene precio en la tabla: no suman al total. */
  sin_precio: number;
  /** Llamadas hechas con la clave gratuita de Gemini: cuestan 0. */
  gratuitas: number;
  por_servicio: { clave: string; nombre: string; usd: number; llamadas: number }[];
  por_agente: { clave: string; nombre: string; usd: number; llamadas: number }[];
}

export const NOMBRES_DE_SERVICIO: Record<string, string> = {
  'gemini:texto': 'Gemini, textos',
  'gemini:imagen': 'Gemini, imágenes',
  'tavily:busqueda': 'Tavily, búsquedas',
  'serper:busqueda': 'Serper, imágenes de Google',
  'pixabay:busqueda': 'Pixabay, fotos libres',
  'openverse:busqueda': 'Openverse, fotos con licencia abierta',
};

export const NOMBRES_DE_AGENTE: Record<string, string> = {
  estratega: 'Marca',
  taxonomo: 'Secciones del catálogo',
  buscador: 'Búsqueda de productos de marca',
  redactor: 'Fichas',
  disenador: 'Diseño de imágenes',
  maquetador: 'Textos para redes',
  escenas: 'Escenas con IA',
  fotos: 'Fotos de productos sin imagen',
  referencia: 'Referencias que subes para el flyer',
  inspiracion: 'Flyers de internet para inspirarte',
};

function agrupar(costos: CostoDeLlamada[], clave: (c: CostoDeLlamada) => string, nombres: Record<string, string>) {
  const grupos = new Map<string, { usd: number; llamadas: number }>();
  for (const c of costos) {
    const k = clave(c);
    const g = grupos.get(k) ?? { usd: 0, llamadas: 0 };
    g.usd += c.costo_usd ?? 0;
    g.llamadas += 1;
    grupos.set(k, g);
  }
  return [...grupos.entries()]
    .map(([k, g]) => ({ clave: k, nombre: nombres[k] ?? k, usd: redondear(g.usd), llamadas: g.llamadas }))
    .sort((a, b) => b.usd - a.usd || b.llamadas - a.llamadas);
}

export function resumirCostos(costos: CostoDeLlamada[]): ResumenDeCostos {
  return {
    total_usd: redondear(costos.reduce((suma, c) => suma + (c.costo_usd ?? 0), 0)),
    llamadas: costos.length,
    sin_precio: costos.filter((c) => c.costo_usd === null).length,
    gratuitas: costos.filter((c) => c.gratuita).length,
    por_servicio: agrupar(costos, (c) => `${c.servicio}:${c.tipo}`, NOMBRES_DE_SERVICIO),
    por_agente: agrupar(costos, (c) => c.agente, NOMBRES_DE_AGENTE),
  };
}

/** Un monto en dólares para el dueño: centavos con 2 decimales y montos chicos con 4. */
export function dolares(usd: number): string {
  if (usd === 0) return 'US$ 0.00';
  if (usd < 0.01) return `US$ ${usd.toFixed(4)}`;
  return `US$ ${usd.toFixed(2)}`;
}
