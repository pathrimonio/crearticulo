import { clienteGemini, type ClienteModelo, type UsoDeModelo } from '@crearticulo/agents';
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

export function clienteModelo(
  variableDeModelo: keyof typeof MODELOS_POR_DEFECTO,
  alUsar?: (uso: UsoDeModelo) => void | Promise<void>,
): ClienteModelo {
  return clienteGemini({ clave: variable('GEMINI_API_KEY'), modelo: modeloElegido(variableDeModelo), alUsar });
}
