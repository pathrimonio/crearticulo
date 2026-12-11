import { describe, expect, it } from 'vitest';
import {
  AltaNegocio,
  costoDeFicha,
  costoPorProducto,
  disponibilidadDeNiveles,
  escenasQueCuentan,
  generarImagenGemini,
  instruccionesDeEscena,
  listarModelosGemini,
  modelosDeLosNiveles,
  montoEnDolares,
  NIVELES,
  NIVELES_DE_DETALLE,
  PedidoDeEscena,
  quedanEscenas,
  TOPE_DE_ESCENAS,
} from '../src/index.ts';

function respuestaJson(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });
}

describe('Niveles de detalle', () => {
  it('hay tres niveles y cada uno sube de modelo y de precio', () => {
    expect(NIVELES_DE_DETALLE).toEqual(['rapido', 'detallado', 'maximo']);
    const totales = NIVELES_DE_DETALLE.map((n) => costoPorProducto(n).total);
    expect(totales[0]).toBeLessThan(totales[1]!);
    expect(totales[1]).toBeLessThan(totales[2]!);
    // El nivel de siempre sigue con el modelo que ya escribía las fichas.
    expect(NIVELES.detallado.fichas.modelo).toBe('gemini-3-flash-preview');
  });

  it('las fichas usan modelos del nivel gratuito: con la clave gratuita no cuestan', () => {
    expect(NIVELES_DE_DETALLE.every((n) => NIVELES[n].fichas.gratis)).toBe(true);
    expect(NIVELES.maximo.fichas.modelo).toBe('gemini-4-hydrogen');
    expect(NIVELES_DE_DETALLE.map((n) => costoDeFicha(n))).toEqual([0, 0, 0]);
    // Por producto solo cuentan las escenas, que van con la clave de pago.
    expect(costoPorProducto('maximo').total).toBeCloseTo(3 * 0.134, 8);
  });

  it('sin clave gratuita estima la ficha por tokens y suma hasta 3 escenas', () => {
    expect(costoDeFicha('detallado', false)).toBeCloseTo((2000 * 0.5 + 2500 * 3) / 1e6, 8);
    expect(costoDeFicha('maximo', false)).toBeCloseTo((2000 * 1.5 + 2500 * 7.5) / 1e6, 8);
    const { ficha, escena, total } = costoPorProducto('maximo', TOPE_DE_ESCENAS, false);
    expect(escena).toBe(0.134);
    expect(total).toBeCloseTo(ficha + 3 * 0.134, 8);
    expect(costoPorProducto('rapido', 10).total).toBeCloseTo(costoPorProducto('rapido', TOPE_DE_ESCENAS).total, 8);
    expect(costoPorProducto('rapido', 0).total).toBeCloseTo(costoDeFicha('rapido'), 8);
  });

  it('muestra los montos en dólares sin falsa precisión', () => {
    expect(montoEnDolares(0.0085)).toBe('menos de US$ 0.01');
    expect(montoEnDolares(0.067)).toBe('US$ 0.07');
    expect(montoEnDolares(0.4355)).toBe('US$ 0.44');
  });

  it('marca qué niveles tiene la clave de Gemini', () => {
    const disponibles = disponibilidadDeNiveles(['models/gemini-3-flash-preview', 'gemini-3.1-flash-image', 'gemini-3.1-flash-lite']);
    expect(disponibles.detallado).toEqual({ fichas: true, escenas: true });
    expect(disponibles.rapido).toEqual({ fichas: true, escenas: false });
    expect(disponibles.maximo).toEqual({ fichas: false, escenas: false });
    expect(modelosDeLosNiveles()).toHaveLength(6);
  });

  it('mira las fichas en la clave gratuita y las escenas en la de pago', () => {
    const gratuita = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-4-hydrogen'];
    const dePago = ['gemini-3.1-flash-image', 'gemini-3-pro-image'];
    const disponibles = disponibilidadDeNiveles(gratuita, undefined, dePago);
    expect(disponibles.rapido).toEqual({ fichas: true, escenas: false });
    expect(disponibles.detallado).toEqual({ fichas: true, escenas: true });
    expect(disponibles.maximo).toEqual({ fichas: true, escenas: true });
  });

  it('el alta guarda el nivel elegido, y sin elegir queda el de siempre', () => {
    const base = { negocio: { nombre: 'Dulce Pacha', frase: 'Postres', rubro: 'Repostería' }, productos: [{ nombre: 'Torta' }] };
    expect(AltaNegocio.parse(base).nivel_detalle).toBe('detallado');
    expect(AltaNegocio.parse({ ...base, nivel_detalle: 'maximo' }).nivel_detalle).toBe('maximo');
    expect(AltaNegocio.safeParse({ ...base, nivel_detalle: 'turbo' }).success).toBe(false);
  });
});

describe('Escenas con IA', () => {
  it('tope de 3: las fallidas no cuentan', () => {
    const escenas = [{ estado: 'lista' as const }, { estado: 'fallida' as const }, { estado: 'generando' as const }];
    expect(escenasQueCuentan(escenas)).toBe(2);
    expect(quedanEscenas(escenas)).toBe(1);
    expect(quedanEscenas([...escenas, { estado: 'lista' as const }, { estado: 'lista' as const }])).toBe(0);
  });

  it('pide mantener el producto tal cual, con la marca y el rubro, sin texto, y cambia de ambiente en cada escena', () => {
    const datos = {
      negocio: { nombre: 'Dulce Pacha', rubro: 'repostería' },
      marca: { estilo: 'cálido y artesanal', paleta: [{ rol: 'primario', hex: '#5B3A29' }] },
      producto: { nombre: 'Torta de chocolate', tipo: 'producto' as const },
      anteriores: 0,
    };
    const primera = instruccionesDeEscena(datos);
    expect(primera).toContain('Torta de chocolate');
    expect(primera).toContain('repostería');
    expect(primera).toContain('#5B3A29');
    expect(primera).toMatch(/referencia exacta/);
    expect(primera).toMatch(/Sin texto/);
    const segunda = instruccionesDeEscena({ ...datos, anteriores: 1, idea: 'con café al lado' });
    expect(segunda).not.toBe(primera);
    expect(segunda).toContain('con café al lado');
  });

  it('valida el pedido de escena', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(PedidoDeEscena.safeParse({ negocio_id: id, producto_id: id }).success).toBe(true);
    expect(PedidoDeEscena.safeParse({ negocio_id: id, producto_id: id, idea: 'x'.repeat(301) }).success).toBe(false);
    expect(PedidoDeEscena.safeParse({ negocio_id: 'otro', producto_id: id }).success).toBe(false);
  });

  it('pide a Gemini solo la imagen, cuadrada, con la foto antes de las instrucciones', async () => {
    const llamadas: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string | URL | Request, init?: RequestInit) => {
      llamadas.push({ url: String(url), init: init ?? {} });
      return respuestaJson({ candidates: [{ content: { parts: [{ text: 'listo' }, { inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } }] });
    }) as typeof fetch;
    const imagen = await generarImagenGemini({
      clave: 'clave', modelo: 'gemini-3.1-flash-image', fetch: f,
      instrucciones: 'Crea una escena', referencia: { mime: 'image/jpeg', base64: 'BBBB' },
    });
    expect(imagen).toEqual({ mime: 'image/png', base64: 'AAAA' });
    const cuerpo = JSON.parse(String(llamadas[0]!.init.body));
    expect(llamadas[0]!.url).toContain('gemini-3.1-flash-image:generateContent');
    expect(cuerpo.contents[0].parts[0].inline_data).toEqual({ mime_type: 'image/jpeg', data: 'BBBB' });
    expect(cuerpo.contents[0].parts[1].text).toBe('Crea una escena');
    expect(cuerpo.generationConfig).toEqual({ responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } });
  });

  it('explica cuando Gemini no devuelve imagen o rechaza el modelo', async () => {
    const sinImagen = (async () => respuestaJson({ candidates: [{ content: { parts: [{ text: 'no' }] }, finishReason: 'IMAGE_SAFETY' }] })) as typeof fetch;
    await expect(generarImagenGemini({ clave: 'c', modelo: 'm', fetch: sinImagen, instrucciones: 'x', referencia: { mime: 'image/png', base64: 'A' } }))
      .rejects.toThrow(/sin imagen \(IMAGE_SAFETY\)/);
    const sinModelo = (async () => new Response('not found', { status: 404 })) as typeof fetch;
    await expect(generarImagenGemini({ clave: 'c', modelo: 'm', fetch: sinModelo, instrucciones: 'x', referencia: { mime: 'image/png', base64: 'A' } }))
      .rejects.toThrow(/Gemini respondió 404/);
  });

  it('lista los modelos de la clave que generan contenido, página por página', async () => {
    const paginas = [
      { models: [{ name: 'models/gemini-3-flash-preview', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embedding', supportedGenerationMethods: ['embedContent'] }], nextPageToken: 'p2' },
      { models: [{ name: 'models/gemini-3.1-flash-image', supportedGenerationMethods: ['generateContent'] }] },
    ];
    const urls: string[] = [];
    const f = (async (url: string | URL | Request) => {
      urls.push(String(url));
      return respuestaJson(paginas[urls.length - 1]);
    }) as typeof fetch;
    expect(await listarModelosGemini({ clave: 'c', fetch: f })).toEqual(['gemini-3-flash-preview', 'gemini-3.1-flash-image']);
    expect(urls[1]).toContain('pageToken=p2');
    expect(urls[0]).not.toContain('key=');
  });
});
