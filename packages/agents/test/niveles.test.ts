import { describe, expect, it } from 'vitest';
import {
  AltaNegocio,
  costoDeEscena,
  costoDeFicha,
  disponibilidadDeNiveles,
  escenasQueCuentan,
  FICHAS,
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
  it('hay tres niveles de imagen y cada uno sube de modelo y de precio', () => {
    expect(NIVELES_DE_DETALLE).toEqual(['rapido', 'detallado', 'maximo']);
    const precios = NIVELES_DE_DETALLE.map((n) => costoDeEscena(n));
    expect(precios[0]).toBeLessThan(precios[1]!);
    expect(precios[1]).toBeLessThan(precios[2]!);
  });

  it('las fichas no tienen nivel: siempre van con el mejor modelo gratuito', () => {
    expect(FICHAS).toMatchObject({ modelo: 'gemini-4-hydrogen', gratis: true });
    expect(costoDeFicha()).toBe(0);
    // Sin clave gratuita se estima por tokens con el precio del nivel pagado.
    expect(costoDeFicha(false)).toBeCloseTo((2000 * 1.5 + 2500 * 7.5) / 1e6, 8);
  });

  it('muestra los montos en dólares sin falsa precisión', () => {
    expect(montoEnDolares(0.0085)).toBe('menos de US$ 0.01');
    expect(montoEnDolares(0.067)).toBe('US$ 0.07');
    expect(montoEnDolares(0.4355)).toBe('US$ 0.44');
  });

  it('marca qué niveles de imagen tiene la clave de pago', () => {
    const disponibles = disponibilidadDeNiveles(['models/gemini-3.1-flash-image', 'gemini-3-flash-preview']);
    expect(disponibles.detallado).toEqual({ escenas: true });
    expect(disponibles.rapido).toEqual({ escenas: false });
    expect(disponibles.maximo).toEqual({ escenas: false });
    expect(modelosDeLosNiveles()).toHaveLength(4);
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
    expect(PedidoDeEscena.parse({ negocio_id: id, producto_id: id, nivel: 'maximo' }).nivel).toBe('maximo');
    expect(PedidoDeEscena.safeParse({ negocio_id: id, producto_id: id, nivel: 'turbo' }).success).toBe(false);
    expect(PedidoDeEscena.parse({ negocio_id: id, producto_id: id, formato: 'historia' }).formato).toBe('historia');
    expect(PedidoDeEscena.safeParse({ negocio_id: id, producto_id: id, formato: 'banner' }).success).toBe(false);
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

  it('pide la proporción del uso y el tamaño, y devuelve lo que Gemini dice que usó', async () => {
    let cuerpo: { generationConfig?: unknown } = {};
    const f = (async (_url: string | URL | Request, init?: RequestInit) => {
      cuerpo = JSON.parse(String(init?.body));
      return respuestaJson({
        candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } }],
        usageMetadata: { promptTokenCount: 1500, candidatesTokenCount: 1680, thoughtsTokenCount: 200 },
        modelVersion: 'gemini-3.1-flash-image-preview',
      });
    }) as typeof fetch;
    const imagen = await generarImagenGemini({
      clave: 'c', modelo: 'gemini-3.1-flash-image', fetch: f, instrucciones: 'x',
      referencia: { mime: 'image/png', base64: 'A' }, proporcion: '9:16', tamano: '2K',
    });
    expect(cuerpo.generationConfig).toEqual({ responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '9:16', imageSize: '2K' } });
    expect(imagen.uso).toEqual({ modelo: 'gemini-3.1-flash-image-preview', tokens_entrada: 1500, tokens_pensados: 200 });
  });

  it('cada nivel pide un tamaño que su modelo hace, sin subir el precio de antes', () => {
    expect(NIVELES.rapido.escenas.tamano).toBeNull();
    expect(NIVELES.detallado.escenas.tamano).toBe('1K');
    expect(NIVELES.maximo.escenas.tamano).toBe('2K');
    expect(costoDeEscena('detallado')).toBe(0.067);
    expect(costoDeEscena('maximo')).toBe(0.134);
    // Subir Detallado a 2K o 4K cuesta más, según la página de precios.
    expect(costoDeEscena('detallado', '2K')).toBe(0.101);
    expect(costoDeEscena('detallado', '4K')).toBe(0.151);
    expect(costoDeEscena('maximo', '4K')).toBe(0.24);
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
