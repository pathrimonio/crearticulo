import { describe, expect, it } from 'vitest';
import { clienteGemini, MARGEN_DE_SALIDA, urlGemini } from '../src/index.ts';

function respuestaJson(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });
}

function fetchFalso(respuesta: Response) {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(url), init: init ?? {} });
    return respuesta;
  }) as typeof fetch;
  return { f, llamadas };
}

const peticion = { sistema: 'Eres el Estratega', mensaje: 'Propón una marca', maxTokens: 1500 };

describe('clienteGemini', () => {
  it('llama a generateContent con la clave en la cabecera, no en la URL', async () => {
    const { f, llamadas } = fetchFalso(respuestaJson({
      candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason: 'STOP' }],
    }));
    const texto = await clienteGemini({ clave: 'clave-de-prueba', modelo: 'modelo-x', fetch: f }).completar(peticion);

    expect(texto).toBe('{"ok":true}');
    expect(llamadas).toHaveLength(1);
    const { url, init } = llamadas[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/modelo-x:generateContent');
    expect(url).not.toContain('clave-de-prueba');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('clave-de-prueba');
    const cuerpo = JSON.parse(String(init.body));
    expect(cuerpo.system_instruction.parts[0].text).toBe('Eres el Estratega');
    expect(cuerpo.contents[0].parts[0].text).toBe('Propón una marca');
    expect(cuerpo.generationConfig.maxOutputTokens).toBe(1500 * MARGEN_DE_SALIDA);
  });

  it('HU07: manda la foto como parte inline antes del texto', async () => {
    const { f, llamadas } = fetchFalso(respuestaJson({
      candidates: [{ content: { parts: [{ text: '{}' }] }, finishReason: 'STOP' }],
    }));
    await clienteGemini({ clave: 'k', modelo: 'm', fetch: f })
      .completar({ ...peticion, imagenes: [{ mime: 'image/png', base64: 'QUJD' }] });
    const partes = JSON.parse(String(llamadas[0]!.init.body)).contents[0].parts;
    expect(partes).toEqual([{ inline_data: { mime_type: 'image/png', data: 'QUJD' } }, { text: 'Propón una marca' }]);
  });

  it('ignora las partes de pensamiento y une el resto', async () => {
    const { f } = fetchFalso(respuestaJson({
      candidates: [{ content: { parts: [{ text: 'pensando…', thought: true }, { text: 'a' }, { text: 'b' }] }, finishReason: 'STOP' }],
    }));
    expect(await clienteGemini({ clave: 'k', modelo: 'm', fetch: f }).completar(peticion)).toBe('ab');
  });

  it('falla con un mensaje claro si la API responde con error', async () => {
    const { f } = fetchFalso(new Response('API key not valid', { status: 400 }));
    await expect(clienteGemini({ clave: 'k', modelo: 'm', fetch: f }).completar(peticion))
      .rejects.toThrow('Gemini respondió 400');
  });

  it('falla si la petición fue bloqueada', async () => {
    const { f } = fetchFalso(respuestaJson({ promptFeedback: { blockReason: 'SAFETY' } }));
    await expect(clienteGemini({ clave: 'k', modelo: 'm', fetch: f }).completar(peticion))
      .rejects.toThrow('bloqueó la petición: SAFETY');
  });

  it('falla si no hay texto o si la respuesta llegó cortada', async () => {
    const vacia = fetchFalso(respuestaJson({ candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] }));
    await expect(clienteGemini({ clave: 'k', modelo: 'm', fetch: vacia.f }).completar(peticion))
      .rejects.toThrow('sin texto (SAFETY)');
    const cortada = fetchFalso(respuestaJson({ candidates: [{ content: { parts: [{ text: '{"a":' }] }, finishReason: 'MAX_TOKENS' }] }));
    await expect(clienteGemini({ clave: 'k', modelo: 'm', fetch: cortada.f }).completar(peticion))
      .rejects.toThrow('MAX_TOKENS');
  });
});

describe('urlGemini', () => {
  it('acepta el nombre con o sin el prefijo models/', () => {
    expect(urlGemini('models/abc-1.5')).toBe(urlGemini('abc-1.5'));
  });
  it('rechaza nombres que cambiarían la URL', () => {
    expect(() => urlGemini('abc/../otro')).toThrow('no válido');
    expect(() => urlGemini('abc?key=1')).toThrow('no válido');
  });
});
