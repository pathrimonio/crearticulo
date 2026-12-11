import { clienteGemini, NIVEL_POR_DEFECTO, NivelDeDetalle, NIVELES, type ClienteModelo, type UsoDeModelo } from '@crearticulo/agents';
import { variable } from './http.ts';

/**
 * Modelos por defecto: los mismos que ya usan otras apps del portal con la
 * misma clave de Gemini. Marca y textos usan el de Pathcom; clasificar usa el
 * de FormalIA. Un secreto MODELO_MARCA o MODELO_RAPIDO los reemplaza sin
 * tocar código.
 */
export const MODELOS_POR_DEFECTO = {
  MODELO_MARCA: 'gemini-3-flash-preview',
  MODELO_RAPIDO: 'gemini-flash-lite-latest',
} as const;

/**
 * Cliente del modelo de IA: Gemini, con la clave de Google AI Studio que el
 * portal ya usa (secreto GEMINI_API_KEY). La clave vive solo en los secretos
 * de Supabase.
 */
export function modeloElegido(variableDeModelo: keyof typeof MODELOS_POR_DEFECTO): string {
  return Deno.env.get(variableDeModelo)?.trim() || MODELOS_POR_DEFECTO[variableDeModelo];
}

/** Avisa el uso de cada llamada, para anotar su costo en costos_api. */
type AlUsar = (uso: UsoDeModelo) => void | Promise<void>;

export function clienteModelo(variableDeModelo: keyof typeof MODELOS_POR_DEFECTO, alUsar?: AlUsar): ClienteModelo {
  return clienteGemini({ clave: variable('GEMINI_API_KEY'), modelo: modeloElegido(variableDeModelo), alUsar });
}

export function clienteDelModelo(modelo: string, alUsar?: AlUsar): ClienteModelo {
  return clienteGemini({ clave: variable('GEMINI_API_KEY'), modelo, alUsar });
}

/**
 * El modelo que escribe las fichas según el nivel de detalle del negocio. El
 * nivel "detallado" respeta el secreto MODELO_MARCA, como hasta ahora. Un
 * secreto MODELO_FICHAS_<NIVEL> lo reemplaza.
 */
export function modeloDeFichas(nivel: NivelDeDetalle): string {
  const propio = Deno.env.get(`MODELO_FICHAS_${nivel.toUpperCase()}`)?.trim();
  if (propio) return propio;
  return nivel === 'detallado' ? modeloElegido('MODELO_MARCA') : NIVELES[nivel].fichas.modelo;
}

/** El modelo de imagen que genera las escenas según el nivel. Un secreto MODELO_ESCENAS_<NIVEL> lo reemplaza. */
export function modeloDeEscenas(nivel: NivelDeDetalle): string {
  return Deno.env.get(`MODELO_ESCENAS_${nivel.toUpperCase()}`)?.trim() || NIVELES[nivel].escenas.modelo;
}

/** El nivel guardado del negocio, o el de siempre si no se puede leer. */
export function nivelDe(valor: unknown): NivelDeDetalle {
  const leido = NivelDeDetalle.safeParse(valor);
  return leido.success ? leido.data : NIVEL_POR_DEFECTO;
}
