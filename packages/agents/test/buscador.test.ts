import { describe, expect, it } from 'vitest';
import {
  buscarEnTavily,
  leerRespuestaTavily,
  consultaDeBusqueda,
  descargarImagen,
  descargarPagina,
  elegirPagina,
  esSitioDeLaMarca,
  esUrlPublica,
  fotoParaDisenar,
  imagenesEncontradasEditables,
  investigacionDelPaso,
  leerDatosDePagina,
  leerPagina,
  ordenarImagenes,
  type ImagenCandidata,
} from '../src/buscador.ts';
import { clienteGrabado } from '../src/index.ts';
import { texto } from './datos.ts';

const PAGINA = `<!doctype html><html><head>
<title>Galaxy A15 | Samsung Perú</title>
<meta property="og:image" content="https://images.samsung.com/pe/a15/frente.jpg">
<meta name="twitter:image" content="/pe/a15/lado.webp">
<link rel="icon" href="/favicon.ico">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Galaxy A15","brand":{"@type":"Brand","name":"Samsung"},
"image":["https://images.samsung.com/pe/a15/frente.jpg","https://images.samsung.com/pe/a15/atras.png","https://images.samsung.com/logo.svg"],
"additionalProperty":[{"name":"Batería","value":"5000 mAh"}]}</script>
<script>var secreto = 'no debe salir';</script>
<style>.x{color:red}</style>
</head><body><h1>Galaxy A15</h1><p>Pantalla Super AMOLED de 6,5&quot; y cámara de 50 MP.</p></body></html>`;

function respuesta(cuerpo: string | Uint8Array, init: { status?: number; headers?: Record<string, string>; url?: string } = {}) {
  const r = new Response(cuerpo as BodyInit, { status: init.status ?? 200, headers: init.headers });
  if (init.url) Object.defineProperty(r, 'url', { value: init.url });
  return r;
}

describe('US-CRE-21: el Buscador solo pide direcciones públicas', () => {
  it.each([
    ['https://www.samsung.com/pe/a15/', true],
    ['http://www.samsung.com/', false],
    ['https://localhost/a', false],
    ['https://127.0.0.1/a', false],
    ['https://[::1]/a', false],
    ['https://intranet/a', false],
    ['https://servidor.internal/a', false],
    ['https://usuario:clave@samsung.com/', false],
    ['https://samsung.com:8443/', false],
    ['no es una dirección', false],
  ])('%s → %s', (url, esperado) => {
    expect(esUrlPublica(url)).toBe(esperado);
  });
});

describe('US-CRE-21: leer la página del producto', () => {
  it('toma título, fotos declaradas sin iconos ni logos, datos de producto y texto visible sin scripts', () => {
    const pagina = leerPagina(PAGINA, 'https://www.samsung.com/pe/a15/');
    expect(pagina.titulo).toBe('Galaxy A15 | Samsung Perú');
    expect(pagina.dominio).toBe('samsung.com');
    expect([...pagina.imagenes].sort()).toEqual([
      'https://images.samsung.com/pe/a15/atras.png',
      'https://images.samsung.com/pe/a15/frente.jpg',
      'https://www.samsung.com/pe/a15/lado.webp',
    ]);
    expect(pagina.datos).toContain('Marca: Samsung');
    expect(pagina.datos).toContain('Batería: 5000 mAh');
    expect(pagina.texto).toContain('Pantalla Super AMOLED de 6,5" y cámara de 50 MP.');
    expect(pagina.texto).not.toContain('secreto');
    expect(pagina.texto).not.toContain('color:red');
  });

  it('sigue redirecciones públicas y corta las que llevan a la red interna', async () => {
    const pedidos: string[] = [];
    const pedir = (async (url: string) => {
      pedidos.push(url);
      if (url.endsWith('/viejo')) return respuesta('', { status: 301, headers: { location: '/pe/a15/' } });
      return respuesta(PAGINA, { headers: { 'content-type': 'text/html; charset=utf-8' }, url });
    }) as unknown as typeof fetch;
    const pagina = await descargarPagina('https://www.samsung.com/viejo', pedir);
    expect(pedidos).toEqual(['https://www.samsung.com/viejo', 'https://www.samsung.com/pe/a15/']);
    expect(pagina.url).toBe('https://www.samsung.com/pe/a15/');

    const haciaAdentro = (async () => respuesta('', { status: 302, headers: { location: 'https://127.0.0.1/admin' } })) as unknown as typeof fetch;
    await expect(descargarPagina('https://www.samsung.com/a', haciaAdentro)).rejects.toThrow('no es pública');
  });

  it('no acepta lo que no es una página', async () => {
    const pdf = (async () => respuesta('%PDF', { headers: { 'content-type': 'application/pdf' } })) as unknown as typeof fetch;
    await expect(descargarPagina('https://www.samsung.com/a.pdf', pdf)).rejects.toThrow('no es una página web');
  });
});

describe('US-CRE-21: descargar la foto que aprobó el dueño', () => {
  it('acepta JPG, PNG y WEBP', async () => {
    const pedir = (async () => respuesta(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/webp' } })) as unknown as typeof fetch;
    const imagen = await descargarImagen('https://images.samsung.com/a.webp', pedir);
    expect(imagen).toMatchObject({ mime: 'image/webp', extension: 'webp' });
    expect(imagen.bytes.byteLength).toBe(3);
  });

  it('rechaza otros formatos y las imágenes de más de 10 MB', async () => {
    const svg = (async () => respuesta('<svg/>', { headers: { 'content-type': 'image/svg+xml' } })) as unknown as typeof fetch;
    await expect(descargarImagen('https://images.samsung.com/a.svg', svg)).rejects.toThrow('no es JPG, PNG ni WEBP');
    const grande = (async () => respuesta('x', { headers: { 'content-type': 'image/jpeg', 'content-length': String(11 * 1024 * 1024) } })) as unknown as typeof fetch;
    await expect(descargarImagen('https://images.samsung.com/a.jpg', grande)).rejects.toThrow('demasiado grande');
  });
});

describe('US-CRE-21: búsqueda por marca y modelo con Tavily', () => {
  it('busca en Tavily con la clave en la cabecera, un solo pedido, y cada foto llega con su página', async () => {
    const pedidos: { url: string; init: RequestInit }[] = [];
    const pedir = (async (url: string, init?: RequestInit) => {
      pedidos.push({ url, init: init ?? {} });
      return Response.json({
        query: 'Samsung Galaxy A15',
        images: [{ url: 'https://suelta.com/sin-pagina.jpg' }],
        results: [
          { url: 'https://www.mercadolibre.com.pe/a15', title: 'A15 en tienda', images: [{ url: 'https://http2.mlstatic.com/a15.jpg' }] },
          { url: 'https://www.samsung.com/pe/a15/', title: 'Galaxy A15', images: [
            { url: 'https://images.samsung.com/a15-negro.jpg', description: 'Galaxy A15 negro' },
            'https://images.samsung.com/a15-azul.png',
            { url: 'https://www.samsung.com/logo.svg' },
          ] },
          { url: 'http://inseguro.com/a15', title: 'x', images: [{ url: 'https://inseguro.com/a.jpg' }] },
        ],
        usage: { credits: 1 },
      });
    }) as unknown as typeof fetch;
    const { paginas, imagenes, creditos } = await buscarEnTavily('Samsung Galaxy A15', { clave: 'tvly-prueba', fetch: pedir });
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.url).toBe('https://api.tavily.com/search');
    expect((pedidos[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer tvly-prueba');
    const cuerpo = JSON.parse(String(pedidos[0]!.init.body));
    expect(cuerpo).toMatchObject({ query: 'Samsung Galaxy A15', search_depth: 'basic', include_images: true, include_usage: true, auto_parameters: false });
    expect(creditos).toBe(1);
    expect(paginas.map((p) => p.dominio)).toEqual(['mercadolibre.com.pe', 'samsung.com']);
    // La foto suelta (sin página) y el logo no se proponen; la de la tienda se descarta al ordenar.
    expect(imagenes.map((i) => i.imagen_url)).toEqual([
      'https://http2.mlstatic.com/a15.jpg',
      'https://images.samsung.com/a15-negro.jpg',
      'https://images.samsung.com/a15-azul.png',
    ]);
    expect(imagenes[1]).toEqual({ imagen_url: 'https://images.samsung.com/a15-negro.jpg', pagina_url: 'https://www.samsung.com/pe/a15/', pagina_titulo: 'Galaxy A15', dominio: 'samsung.com' });
    expect(elegirPagina(paginas, 'Samsung Galaxy A15')?.url).toBe('https://www.samsung.com/pe/a15/');
  });

  it('explica en español por qué Tavily no respondió', async () => {
    const con = (status: number) => (async () => new Response('{}', { status })) as unknown as typeof fetch;
    await expect(buscarEnTavily('x', { clave: 'k', fetch: con(401) })).rejects.toThrow('la clave de Tavily no es válida');
    await expect(buscarEnTavily('x', { clave: 'k', fetch: con(432) })).rejects.toThrow('se acabaron los créditos de Tavily');
    await expect(buscarEnTavily('x', { clave: 'k', fetch: con(429) })).rejects.toThrow('demasiados pedidos');
    await expect(buscarEnTavily('x', { clave: 'k', fetch: con(500) })).rejects.toThrow('Tavily respondió 500');
  });

  it('guarda aparte las fotos sueltas de Tavily, con el sitio que las guarda', () => {
    const leido = leerRespuestaTavily({
      results: [{ url: 'https://tienda.pe/bici', title: 'Bici', images: [] }],
      images: ['https://cdn.fotos.com/bici-verde.jpg', 'https://cdn.fotos.com/logo.png', { url: 'https://img.otra.com/b.webp', description: 'Bici verde' }],
    });
    expect(leido.imagenes).toEqual([]);
    expect(leido.sueltas).toEqual([
      { imagen_url: 'https://cdn.fotos.com/bici-verde.jpg', pagina_url: 'https://cdn.fotos.com/bici-verde.jpg', pagina_titulo: '', dominio: 'cdn.fotos.com' },
      { imagen_url: 'https://img.otra.com/b.webp', pagina_url: 'https://img.otra.com/b.webp', pagina_titulo: 'Bici verde', dominio: 'img.otra.com' },
    ]);
  });

  it('si Tavily no contesta a tiempo, avisa en vez de quedarse esperando', async () => {
    const colgado: typeof fetch = (_url, init) => new Promise((_ok, falla) => {
      init?.signal?.addEventListener('abort', () => falla(init.signal!.reason));
    });
    await expect(buscarEnTavily('bici', { clave: 'k', fetch: colgado, esperaMs: 20 })).rejects.toThrow('Tavily tardó demasiado en responder');
  });

  it('si Tavily no dice cuántos créditos usó, cuenta uno', () => {
    expect(leerRespuestaTavily({ results: [] }).creditos).toBe(1);
    expect(leerRespuestaTavily('no es json').paginas).toEqual([]);
  });

  it('nunca toma una tienda o una red social como el sitio de la marca', () => {
    expect(esSitioDeLaMarca('samsung.com', 'Samsung Galaxy A15')).toBe(true);
    expect(esSitioDeLaMarca('samsung.mercadolibre.com.pe', 'Samsung Galaxy A15')).toBe(false);
    expect(esSitioDeLaMarca('facebook.com', 'Facebook Portal')).toBe(false);
    expect(elegirPagina([{ url: 'https://www.amazon.com/a', titulo: '', dominio: 'amazon.com' }], 'Samsung A15')).toBeNull();
  });

  it('busca la marca y el nombre sin repetir palabras', () => {
    expect(consultaDeBusqueda({ nombre: 'Celular Galaxy A15', marca_modelo: 'Samsung Galaxy A15' })).toBe('Samsung Galaxy A15 Celular');
  });

  it('propone primero las fotos de la marca, sin tiendas ni repetidas, y como mucho 6', () => {
    const foto = (n: number, dominio: string, de_la_marca: boolean): ImagenCandidata => ({
      imagen_url: `https://${dominio}/${n}.jpg`, pagina_url: `https://${dominio}/p`, pagina_titulo: '', dominio, origen: 'buscador_web', de_la_marca,
    });
    const orden = ordenarImagenes([
      foto(1, 'blog.com', false),
      foto(2, 'amazon.com', false),
      foto(3, 'samsung.com', true),
      foto(3, 'samsung.com', true),
      ...[4, 5, 6, 7, 8].map((n) => foto(n, 'samsung.com', true)),
    ]);
    expect(orden.map((c) => c.imagen_url)).toEqual([3, 4, 5, 6, 7, 8].map((n) => `https://samsung.com/${n}.jpg`));
  });
});

describe('US-CRE-21: lo que el Buscador deja para el Redactor y el Diseñador', () => {
  it('resume la página con el modelo y avisa si no es el mismo producto', async () => {
    const cliente = clienteGrabado([texto({ coincide: false, motivo: 'La página es de otro modelo', caracteristicas: [] })]);
    const { datos } = await leerDatosDePagina({
      negocio: { rubro: 'Tecnología' },
      producto: { nombre: 'Celular A15', marca_modelo: 'Samsung Galaxy A15' },
      pagina: { url: 'https://www.samsung.com/pe/a25/', dominio: 'samsung.com', titulo: 'Galaxy A25', texto: 'Galaxy A25', datos: null },
    }, cliente);
    expect(datos.coincide).toBe(false);
    expect(cliente.peticiones[0]!.mensaje).toContain('samsung.com');
  });

  it('el Redactor solo recibe datos con fuente', () => {
    const fuente = { url: 'https://www.samsung.com/pe/a15/', dominio: 'samsung.com' };
    expect(investigacionDelPaso({ fuente, caracteristicas: ['Batería de 5000 mAh'] })?.fuente.dominio).toBe('samsung.com');
    expect(investigacionDelPaso({ fuente: null, caracteristicas: ['x'] })).toBeNull();
    expect(investigacionDelPaso({ fuente, caracteristicas: [] })).toBeNull();
    expect(investigacionDelPaso(null)).toBeNull();
  });

  it('las fotos encontradas se deciden mientras se arma la estructura o las fichas', () => {
    expect(imagenesEncontradasEditables({ etapa: 'estructura', estado: 'activa' })).toBe(true);
    expect(imagenesEncontradasEditables({ etapa: 'fichas', estado: 'esperando_dueno' })).toBe(true);
    expect(imagenesEncontradasEditables({ etapa: 'imagenes', estado: 'activa' })).toBe(false);
    expect(imagenesEncontradasEditables({ etapa: 'fichas', estado: 'cancelada' })).toBe(false);
  });

  it('se diseña con la foto de la marca que aprobó el dueño; si no hay, con la suya', () => {
    const original = { id: 'o', ruta: 'o.jpg', tipo: 'original', procedencia: 'dueno', aprobada: null, created_at: '2026-12-01' };
    const aprobada = { id: 'a', ruta: 'a.jpg', tipo: 'ilustrativa', procedencia: 'internet', aprobada: true, created_at: '2026-12-02' };
    const sinAprobar = { ...aprobada, id: 'b', aprobada: false, created_at: '2026-12-03' };
    const generada = { ...aprobada, id: 'g', procedencia: 'generada', created_at: '2026-12-04' };
    expect(fotoParaDisenar([original, aprobada, sinAprobar, generada])?.id).toBe('a');
    expect(fotoParaDisenar([original, sinAprobar])?.id).toBe('o');
    expect(fotoParaDisenar([])).toBeNull();
    // La imagen creada con IA que el dueño eligió para un producto sin foto también cuenta.
    const conIa = { ...aprobada, id: 'i', procedencia: 'ia', created_at: '2026-12-05' };
    expect(fotoParaDisenar([original, aprobada, conIa])?.id).toBe('i');
  });
});
