import {
  clienteGemini,
  FICHAS,
  NIVEL_POR_DEFECTO,
  NivelDeDetalle,
  NIVELES,
  precioPorImagen,
  TAMANOS_DE_IMAGEN,
  type ClienteModelo,
  type TamanoDeImagen,
  type UsoDeModelo,
} from '@crearticulo/agents';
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
 * Dos claves de Gemini, cada una en los secretos de Supabase:
 * - GEMINI_API_KEY_GRATIS: de un proyecto de Google sin facturación. Escribe
 *   todos los textos (marca, secciones, búsqueda, fichas, análisis de fotos y
 *   pies para redes) en el nivel gratuito de la API.
 * - GEMINI_API_KEY: la de pago (nivel 1). Solo genera imágenes (escenas).
 * Si falta la gratuita, los textos usan la de pago y se anotan con su costo.
 */
export interface ClaveDeGemini {
  clave: string;
  gratuita: boolean;
}

export function claveDeTexto(): ClaveDeGemini {
  const gratis = Deno.env.get('GEMINI_API_KEY_GRATIS')?.trim();
  return gratis ? { clave: gratis, gratuita: true } : { clave: variable('GEMINI_API_KEY'), gratuita: false };
}

export function claveDeImagen(): ClaveDeGemini {
  return { clave: variable('GEMINI_API_KEY'), gratuita: false };
}

export function modeloElegido(variableDeModelo: keyof typeof MODELOS_POR_DEFECTO): string {
  return Deno.env.get(variableDeModelo)?.trim() || MODELOS_POR_DEFECTO[variableDeModelo];
}

/** Avisa el uso de cada llamada, para anotar su costo en costos_api. */
type AlUsar = (uso: UsoDeModelo) => void | Promise<void>;

/** Los clientes de texto usan la clave gratuita y avisan si la llamada fue gratis. */
export function clienteModelo(variableDeModelo: keyof typeof MODELOS_POR_DEFECTO, alUsar?: AlUsar): ClienteModelo {
  return clienteDelModelo(modeloElegido(variableDeModelo), alUsar);
}

export function clienteDelModelo(modelo: string, alUsar?: AlUsar): ClienteModelo {
  const { clave, gratuita } = claveDeTexto();
  return clienteGemini({ clave, modelo, alUsar: alUsar && ((uso) => alUsar({ ...uso, gratuita })) });
}

/**
 * El modelo que escribe las fichas: siempre el mejor del nivel gratuito, sin
 * nivel que elegir. Un secreto MODELO_FICHAS lo reemplaza.
 */
export function modeloDeFichas(): string {
  return Deno.env.get('MODELO_FICHAS')?.trim() || FICHAS.modelo;
}

/** El modelo de imagen que genera las escenas según el nivel que eligió al generar. Un secreto MODELO_ESCENAS_<NIVEL> lo reemplaza. */
export function modeloDeEscenas(nivel: NivelDeDetalle): string {
  return Deno.env.get(`MODELO_ESCENAS_${nivel.toUpperCase()}`)?.trim() || NIVELES[nivel].escenas.modelo;
}

/**
 * El tamaño de imagen (1K, 2K o 4K) que se pide en cada nivel. Un secreto
 * TAMANO_ESCENAS_<NIVEL> lo cambia sin tocar código, solo si el modelo de ese
 * nivel hace ese tamaño y conocemos su precio; si no, queda el del nivel.
 */
export function tamanoDeEscenas(nivel: NivelDeDetalle): TamanoDeImagen | null {
  const pedido = Deno.env.get(`TAMANO_ESCENAS_${nivel.toUpperCase()}`)?.trim().toUpperCase();
  const valido = TAMANOS_DE_IMAGEN.find((t) => t === pedido);
  if (valido && precioPorImagen(modeloDeEscenas(nivel), valido) !== null) return valido;
  return NIVELES[nivel].escenas.tamano;
}

/** El nivel guardado del negocio, o el de siempre si no se puede leer. */
export function nivelDe(valor: unknown): NivelDeDetalle {
  const leido = NivelDeDetalle.safeParse(valor);
  return leido.success ? leido.data : NIVEL_POR_DEFECTO;
}
