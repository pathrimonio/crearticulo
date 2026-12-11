import { usoDeRespuestaGemini, type MetadatosDeUso, type UsoDeModelo } from './costos.ts';
import type { ClienteModelo } from './estratega.ts';

/**
 * Cliente de la API de Gemini (Google AI Studio). Usa el endpoint
 * generateContent con la clave en la cabecera x-goog-api-key, así la clave
 * nunca viaja en la URL. La clave y el modelo llegan desde fuera (secretos de
 * Supabase), para cambiar de modelo sin tocar código.
 */
export interface OpcionesGemini {
  clave: string;
  modelo: string;
  /** Permite inyectar fetch en las pruebas. */
  fetch?: typeof fetch;
  /**
   * Recibe lo que usó cada llamada (tokens y modelo), para anotar su costo.
   * Si falla, la llamada sigue: anotar el costo nunca frena a un agente.
   */
  alUsar?: (uso: UsoDeModelo) => void | Promise<void>;
}

/**
 * Los modelos de Gemini que piensan gastan parte de maxOutputTokens en pensar,
 * así que se da margen sobre lo que pide el agente para que la respuesta no
 * llegue cortada.
 */
export const MARGEN_DE_SALIDA = 4;

interface RespuestaGemini {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: MetadatosDeUso;
  modelVersion?: string;
}

export function urlGemini(modelo: string): string {
  const limpio = modelo.trim().replace(/^models\//, '');
  if (!/^[A-Za-z0-9._-]+$/.test(limpio)) {
    throw new Error(`Nombre de modelo de Gemini no válido: ${modelo}`);
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${limpio}:generateContent`;
}

export function clienteGemini(opciones: OpcionesGemini): ClienteModelo {
  const pedir = opciones.fetch ?? fetch;
  const url = urlGemini(opciones.modelo);
  return {
    async completar({ sistema, mensaje, maxTokens, imagenes }) {
      const respuesta = await pedir(url, {
        method: 'POST',
        headers: {
          'x-goog-api-key': opciones.clave,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: sistema }] },
          contents: [{
            role: 'user',
            parts: [
              ...(imagenes ?? []).map((imagen) => ({ inline_data: { mime_type: imagen.mime, data: imagen.base64 } })),
              { text: mensaje },
            ],
          }],
          generationConfig: { maxOutputTokens: maxTokens * MARGEN_DE_SALIDA },
        }),
      });
      if (!respuesta.ok) {
        // No se copia el cuerpo entero: puede repetir datos de la petición.
        const detalle = (await respuesta.text()).slice(0, 300);
        throw new Error(`Gemini respondió ${respuesta.status}: ${detalle}`);
      }
      const datos = await respuesta.json() as RespuestaGemini;
      // Se anota antes de revisar la respuesta: Google cobra también las que llegan cortadas.
      const uso = usoDeRespuestaGemini(datos, opciones.modelo);
      if (uso && opciones.alUsar) {
        try {
          await opciones.alUsar(uso);
        } catch {
          // El costo no se pudo anotar; la ficha importa más.
        }
      }
      if (datos.promptFeedback?.blockReason) {
        throw new Error(`Gemini bloqueó la petición: ${datos.promptFeedback.blockReason}`);
      }
      const candidato = datos.candidates?.[0];
      const texto = (candidato?.content?.parts ?? [])
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('');
      if (!texto) {
        const motivo = candidato?.finishReason ?? 'sin candidatos';
        throw new Error(`Gemini respondió sin texto (${motivo})`);
      }
      if (candidato?.finishReason === 'MAX_TOKENS') {
        throw new Error('Gemini cortó la respuesta por longitud (MAX_TOKENS)');
      }
      return texto;
    },
  };
}
