import { usoDeRespuestaGemini, type MetadatosDeUso, type TamanoDeImagen, type UsoDeModelo } from './costos.ts';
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

export interface ImagenGenerada {
  mime: 'image/png' | 'image/jpeg';
  base64: string;
  /** Lo que Gemini dice que usó, para anotar el costo real; falta si no lo dijo. */
  uso?: { modelo: string; tokens_entrada: number; tokens_pensados: number };
}

/** Las proporciones que se piden hoy (catálogo y post, post vertical, historia). */
export type ProporcionDeImagen = '1:1' | '4:5' | '9:16';

interface ParteDeImagen {
  text?: string;
  thought?: boolean;
  inlineData?: { mimeType?: string; data?: string };
  inline_data?: { mime_type?: string; data?: string };
}

/**
 * Genera una imagen con un modelo de imagen de Gemini a partir de una foto de
 * referencia y unas instrucciones. Pide solo la imagen, en la proporción del
 * lugar donde se va a usar (cuadrada si no se dice) y, si se indica, en un
 * tamaño (imageSize; un modelo que solo hace 1K no lo recibe). La foto va
 * antes de las instrucciones. Cada llamada se cobra: quien llama cuida el tope.
 */
export async function generarImagenGemini(opciones: OpcionesGemini & {
  instrucciones: string;
  /** Sin referencia, la imagen sale solo de las instrucciones (producto sin foto). */
  referencia?: { mime: string; base64: string } | null;
  /** Otra imagen ya aprobada del catálogo, para copiar su estilo. Va después de la referencia. */
  referenciaDeEstilo?: { mime: string; base64: string } | null;
  proporcion?: ProporcionDeImagen;
  tamano?: TamanoDeImagen | null;
}): Promise<ImagenGenerada> {
  const pedir = opciones.fetch ?? fetch;
  const respuesta = await pedir(urlGemini(opciones.modelo), {
    method: 'POST',
    headers: { 'x-goog-api-key': opciones.clave, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          ...[opciones.referencia, opciones.referenciaDeEstilo]
            .filter((r): r is { mime: string; base64: string } => Boolean(r))
            .map((r) => ({ inline_data: { mime_type: r.mime, data: r.base64 } })),
          { text: opciones.instrucciones },
        ],
      }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: opciones.proporcion ?? '1:1', ...(opciones.tamano ? { imageSize: opciones.tamano } : {}) },
      },
    }),
  });
  if (!respuesta.ok) {
    const detalle = (await respuesta.text()).slice(0, 300);
    throw new Error(`Gemini respondió ${respuesta.status}: ${detalle}`);
  }
  const datos = await respuesta.json() as {
    candidates?: { content?: { parts?: ParteDeImagen[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
    usageMetadata?: MetadatosDeUso;
    modelVersion?: string;
  };
  const meta = datos.usageMetadata;
  const entero = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
  const uso = meta
    ? {
      modelo: (datos.modelVersion?.trim() || opciones.modelo).replace(/^models\//, ''),
      tokens_entrada: entero(meta.promptTokenCount),
      tokens_pensados: entero(meta.thoughtsTokenCount),
    }
    : undefined;
  if (datos.promptFeedback?.blockReason) {
    throw new Error(`Gemini bloqueó la petición: ${datos.promptFeedback.blockReason}`);
  }
  const candidato = datos.candidates?.[0];
  for (const parte of candidato?.content?.parts ?? []) {
    if (parte.thought) continue;
    const dato = parte.inlineData?.data ?? parte.inline_data?.data;
    const mime = parte.inlineData?.mimeType ?? parte.inline_data?.mime_type ?? '';
    if (dato && (mime === 'image/png' || mime === 'image/jpeg')) return uso ? { mime, base64: dato, uso } : { mime, base64: dato };
  }
  throw new Error(`Gemini respondió sin imagen (${candidato?.finishReason ?? 'sin candidatos'})`);
}

/** Los modelos que la clave puede usar para generar contenido, sin el prefijo "models/". */
export async function listarModelosGemini(opciones: Omit<OpcionesGemini, 'modelo'>): Promise<string[]> {
  const pedir = opciones.fetch ?? fetch;
  const modelos: string[] = [];
  let pagina: string | undefined;
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
    url.searchParams.set('pageSize', '1000');
    if (pagina) url.searchParams.set('pageToken', pagina);
    const respuesta = await pedir(url.toString(), { headers: { 'x-goog-api-key': opciones.clave } });
    if (!respuesta.ok) throw new Error(`Gemini respondió ${respuesta.status} al listar modelos`);
    const datos = await respuesta.json() as {
      models?: { name?: string; supportedGenerationMethods?: string[] }[];
      nextPageToken?: string;
    };
    for (const modelo of datos.models ?? []) {
      if (modelo.name && (modelo.supportedGenerationMethods ?? ['generateContent']).includes('generateContent')) {
        modelos.push(modelo.name.replace(/^models\//, ''));
      }
    }
    pagina = datos.nextPageToken;
    if (!pagina) break;
  }
  return modelos;
}
