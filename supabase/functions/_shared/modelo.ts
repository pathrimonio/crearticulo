import type { ClienteModelo } from '@crearticulo/agents';
import { variable } from './http.ts';

/**
 * Cliente de la API de Claude. El modelo se elige por variable de entorno
 * (MODELO_MARCA para marca y textos, MODELO_RAPIDO para clasificar), así se
 * cambia sin tocar código. La clave vive solo en el servidor.
 */
export function clienteClaude(variableDeModelo: 'MODELO_MARCA' | 'MODELO_RAPIDO'): ClienteModelo {
  const clave = variable('ANTHROPIC_API_KEY');
  const modelo = variable(variableDeModelo);
  return {
    async completar({ sistema, mensaje, maxTokens }) {
      const respuesta = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': clave,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: modelo,
          max_tokens: maxTokens,
          system: sistema,
          messages: [{ role: 'user', content: mensaje }],
        }),
      });
      if (!respuesta.ok) {
        throw new Error(`El modelo respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`);
      }
      const datos = await respuesta.json() as { content?: { type: string; text?: string }[] };
      const texto = datos.content?.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('') ?? '';
      if (!texto) throw new Error('El modelo respondió sin texto');
      return texto;
    },
  };
}
