import { describe, expect, it } from 'vitest';
import {
  clienteGemini,
  costoDeImagenGemini,
  costoDeTavily,
  costoDeTextoGemini,
  dolares,
  precioDeGemini,
  resumirCostos,
  usoDeRespuestaGemini,
  type CostoDeLlamada,
  type UsoDeModelo,
} from '../src/index.ts';

describe('costos de las llamadas a APIs', () => {
  it('encuentra el precio por el comienzo del nombre del modelo', () => {
    expect(precioDeGemini('gemini-3-flash-preview')).toEqual({ entrada: 0.5, salida: 3 });
    expect(precioDeGemini('models/gemini-3.1-flash-lite')).toEqual({ entrada: 0.25, salida: 1.5 });
    // El modelo de imagen no cae en el de texto con el mismo comienzo.
    expect(precioDeGemini('gemini-3.1-flash-lite-image')?.porImagen).toBe(0.0336);
    expect(precioDeGemini('gemini-3.1-flash-image')?.porImagen).toBe(0.067);
    expect(precioDeGemini('gemini-3-flashy')).toBeNull();
    expect(precioDeGemini('modelo-desconocido')).toBeNull();
  });

  it('calcula el costo de una ficha con los tokens de entrada y de salida', () => {
    // 2000 × 0,50 + 2500 × 3,00 por millón = 0,0085
    expect(costoDeTextoGemini({ modelo: 'gemini-3-flash-preview', tokens_entrada: 2000, tokens_salida: 2500 })).toBe(0.0085);
    expect(costoDeTextoGemini({ modelo: 'gemini-flash-lite-latest', tokens_entrada: 1000, tokens_salida: 1000 })).toBeNull();
  });

  it('calcula imágenes y búsquedas', () => {
    expect(costoDeImagenGemini('gemini-3.1-flash-image', 3)).toBe(0.201);
    expect(costoDeImagenGemini('gemini-3-flash-preview', 1)).toBeNull();
    // Por tamaño, con la foto y las instrucciones que se mandaron y lo que pensó.
    expect(costoDeImagenGemini('gemini-3.1-flash-image-preview', 1, 1500, '2K', 200)).toBeCloseTo(0.101 + (1500 * 0.5 + 200 * 3) / 1e6, 6);
    expect(costoDeImagenGemini('gemini-3-pro-image', 1, 0, '2K')).toBe(0.134);
    // Un tamaño que el modelo no hace no tiene precio.
    expect(costoDeImagenGemini('gemini-3.1-flash-lite-image', 1, 0, '2K')).toBeNull();
    expect(costoDeTavily(1)).toBe(0.008);
    expect(costoDeTavily(2)).toBe(0.016);
  });

  it('lee el uso de la respuesta de Gemini y suma lo que pensó como salida', () => {
    expect(usoDeRespuestaGemini({
      usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 300, thoughtsTokenCount: 700 },
      modelVersion: 'gemini-3.1-flash-lite',
    }, 'gemini-flash-lite-latest')).toEqual({ modelo: 'gemini-3.1-flash-lite', tokens_entrada: 1200, tokens_salida: 1000 });
    expect(usoDeRespuestaGemini({ usageMetadata: { promptTokenCount: 10 } }, 'gemini-3-flash-preview'))
      .toEqual({ modelo: 'gemini-3-flash-preview', tokens_entrada: 10, tokens_salida: 0 });
    expect(usoDeRespuestaGemini({}, 'x')).toBeNull();
  });

  it('el cliente de Gemini avisa lo que usó cada llamada, también si llega cortada', async () => {
    const usos: UsoDeModelo[] = [];
    const respuesta = (finishReason: string) => (async () => Response.json({
      candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 30 },
      modelVersion: 'gemini-3-flash-preview',
    })) as unknown as typeof fetch;
    const peticion = { sistema: 's', mensaje: 'm', maxTokens: 100 };
    await clienteGemini({ clave: 'k', modelo: 'gemini-3-flash-preview', fetch: respuesta('STOP'), alUsar: (u) => { usos.push(u); } }).completar(peticion);
    await expect(clienteGemini({ clave: 'k', modelo: 'gemini-3-flash-preview', fetch: respuesta('MAX_TOKENS'), alUsar: (u) => { usos.push(u); } })
      .completar(peticion)).rejects.toThrow('MAX_TOKENS');
    expect(usos).toEqual([
      { modelo: 'gemini-3-flash-preview', tokens_entrada: 100, tokens_salida: 50 },
      { modelo: 'gemini-3-flash-preview', tokens_entrada: 100, tokens_salida: 50 },
    ]);
  });

  it('si anotar el costo falla, la llamada sigue', async () => {
    const f = (async () => Response.json({
      candidates: [{ content: { parts: [{ text: 'hola' }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
    })) as unknown as typeof fetch;
    const texto = await clienteGemini({ clave: 'k', modelo: 'm', fetch: f, alUsar: async () => { throw new Error('sin base'); } })
      .completar({ sistema: 's', mensaje: 'm', maxTokens: 10 });
    expect(texto).toBe('hola');
  });

  it('resume por servicio y por paso, y cuenta aparte lo que no tiene precio', () => {
    const fila = (agente: string, servicio: 'gemini' | 'tavily', tipo: 'texto' | 'busqueda', costo_usd: number | null): CostoDeLlamada =>
      ({ agente, servicio, tipo, modelo: null, costo_usd, created_at: '2026-12-11T20:00:00Z' });
    const resumen = resumirCostos([
      fila('redactor', 'gemini', 'texto', 0.0085),
      fila('redactor', 'gemini', 'texto', 0.0085),
      fila('buscador', 'tavily', 'busqueda', 0.008),
      fila('taxonomo', 'gemini', 'texto', null),
    ]);
    expect(resumen.total_usd).toBe(0.025);
    expect(resumen.llamadas).toBe(4);
    expect(resumen.sin_precio).toBe(1);
    expect(resumen.por_servicio).toEqual([
      { clave: 'gemini:texto', nombre: 'Gemini, textos', usd: 0.017, llamadas: 3 },
      { clave: 'tavily:busqueda', nombre: 'Tavily, búsquedas', usd: 0.008, llamadas: 1 },
    ]);
    expect(resumen.por_agente[0]).toEqual({ clave: 'redactor', nombre: 'Fichas', usd: 0.017, llamadas: 2 });
  });

  it('las llamadas con la clave gratuita cuestan 0 y se cuentan aparte', () => {
    expect(costoDeTextoGemini({ modelo: 'gemini-4-hydrogen', tokens_entrada: 2000, tokens_salida: 2500, gratuita: true })).toBe(0);
    expect(costoDeTextoGemini({ modelo: 'gemini-4-hydrogen', tokens_entrada: 2000, tokens_salida: 2500 })).toBe(0.021750);
    const resumen = resumirCostos([
      { agente: 'redactor', servicio: 'gemini', tipo: 'texto', modelo: 'gemini-3-flash-preview', costo_usd: 0, gratuita: true, created_at: '2026-12-11T20:00:00Z' },
      { agente: 'escenas', servicio: 'gemini', tipo: 'imagen', modelo: 'gemini-3-pro-image', costo_usd: 0.134, gratuita: false, created_at: '2026-12-11T20:00:00Z' },
    ]);
    expect(resumen.gratuitas).toBe(1);
    expect(resumen.total_usd).toBe(0.134);
  });

  it('muestra los montos chicos con cuatro decimales', () => {
    expect(dolares(0)).toBe('US$ 0.00');
    expect(dolares(0.0085)).toBe('US$ 0.0085');
    expect(dolares(1.234)).toBe('US$ 1.23');
  });
});
