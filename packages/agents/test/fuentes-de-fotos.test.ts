import { describe, expect, it } from 'vitest';
import {
  buscarEnOpenverse,
  buscarEnPixabay,
  buscarEnSerper,
  combinarImagenes,
  consultaParaCache,
  etiquetaDeFuente,
  FOTOS_PARA_NUEVO,
  FotoParaNuevo,
  intercalar,
  leerRespuestaOpenverse,
  leerRespuestaPixabay,
  leerRespuestaSerper,
  nombreDeLicencia,
  ordenarFotosParaNuevo,
  SERVICIOS_DE_API,
  URL_SERPER_IMAGENES,
} from '../src/index.ts';

const respuesta = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });

describe('Serper: imágenes de Google', () => {
  it('lee las fotos con su página y deja fuera las que no son seguras', () => {
    const leido = leerRespuestaSerper({
      images: [
        { title: 'Pelota Nike Strike', imageUrl: 'https://tienda.pe/img/pelota.jpg', link: 'https://tienda.pe/pelota', domain: 'tienda.pe' },
        { title: 'Logo', imageUrl: 'https://tienda.pe/logo.png', link: 'https://tienda.pe/' },
        { title: 'Insegura', imageUrl: 'http://otra.pe/pelota.jpg', link: 'https://otra.pe/' },
      ],
      credits: 1,
    });
    expect(leido.creditos).toBe(1);
    expect(leido.imagenes).toEqual([
      { imagen_url: 'https://tienda.pe/img/pelota.jpg', pagina_url: 'https://tienda.pe/pelota', pagina_titulo: 'Pelota Nike Strike', dominio: 'tienda.pe' },
    ]);
  });

  it('manda la clave en la cabecera y la consulta para Perú', async () => {
    let pedido: { url: string; init?: RequestInit } | null = null;
    const falso = (async (url: string, init?: RequestInit) => {
      pedido = { url, init };
      return respuesta({ images: [] });
    }) as unknown as typeof fetch;
    await buscarEnSerper('pelota de fútbol', { clave: 'clave-de-prueba', fetch: falso });
    expect(pedido!.url).toBe(URL_SERPER_IMAGENES);
    expect((pedido!.init!.headers as Record<string, string>)['x-api-key']).toBe('clave-de-prueba');
    expect(JSON.parse(String(pedido!.init!.body))).toMatchObject({ q: 'pelota de fútbol', gl: 'pe', hl: 'es' });
  });

  it('explica una clave inválida', async () => {
    const falso = (async () => respuesta({}, 403)) as unknown as typeof fetch;
    await expect(buscarEnSerper('pelota', { clave: 'x', fetch: falso })).rejects.toThrow('clave de Serper');
  });
});

describe('fotos libres', () => {
  it('Pixabay: muestra la vista previa, guarda la grande y marca su licencia', () => {
    const [foto] = leerRespuestaPixabay({
      hits: [{ pageURL: 'https://pixabay.com/photos/pelota-1/', webformatURL: 'https://pixabay.com/get/a_640.jpg', largeImageURL: 'https://pixabay.com/get/a_1280.jpg', tags: 'pelota, fútbol', user: 'ana' }],
    });
    expect(foto).toEqual({
      imagen_url: 'https://pixabay.com/get/a_640.jpg', descarga_url: 'https://pixabay.com/get/a_1280.jpg',
      pagina_url: 'https://pixabay.com/photos/pelota-1/', pagina_titulo: 'pelota, fútbol', dominio: 'pixabay.com',
      licencia: 'Licencia de Pixabay', autor: 'ana',
    });
  });

  it('Pixabay: pide fotos en español con la consulta de la caché', async () => {
    let url = '';
    const falso = (async (u: string) => { url = u; return respuesta({ hits: [] }); }) as unknown as typeof fetch;
    await buscarEnPixabay('  Pelota   de Fútbol ', { clave: 'k', fetch: falso });
    const pedida = new URL(url);
    expect(pedida.searchParams.get('q')).toBe('pelota de fútbol');
    expect(pedida.searchParams.get('lang')).toBe('es');
    expect(pedida.searchParams.get('image_type')).toBe('photo');
    expect(consultaParaCache('  Pelota   de Fútbol ')).toBe('pelota de fútbol');
  });

  it('Openverse: sin clave, con un nombre genérico y solo licencias para vender y retocar', async () => {
    let pedido: { url: string; init?: RequestInit } | null = null;
    const falso = (async (url: string, init?: RequestInit) => {
      pedido = { url, init };
      return respuesta({
        results: [{ url: 'https://live.staticflickr.com/1/pelota.jpg', foreign_landing_url: 'https://www.flickr.com/photos/x/1', title: 'Pelota', creator: 'luis', license: 'by', license_version: '2.0' }],
      });
    }) as unknown as typeof fetch;
    const fotos = await buscarEnOpenverse('pelota', { fetch: falso });
    const pedida = new URL(pedido!.url);
    expect(pedida.searchParams.get('license_type')).toBe('commercial,modification');
    const cabeceras = pedido!.init!.headers as Record<string, string>;
    expect(cabeceras['user-agent']).toMatch(/^Crearticulo\//);
    expect(cabeceras.authorization).toBeUndefined();
    expect(fotos[0]).toMatchObject({ dominio: 'flickr.com', licencia: 'CC BY 2.0', autor: 'luis' });
  });

  it('nombra las licencias abiertas', () => {
    expect(nombreDeLicencia('cc0', '1.0')).toBe('CC0, dominio público');
    expect(nombreDeLicencia('pdm')).toBe('Dominio público');
    expect(nombreDeLicencia('by-sa', '4.0')).toBe('CC BY-SA 4.0');
    expect(leerRespuestaOpenverse({ nada: true })).toEqual([]);
  });
});

describe('juntar las fuentes', () => {
  const foto = (n: number, fuente: FotoParaNuevo['fuente']) => FotoParaNuevo.parse({
    imagen_url: `https://${fuente}.com/${n}.jpg`, pagina_url: `https://${fuente}.com/${n}`, pagina_titulo: '', dominio: `${fuente}.com`, fuente,
  });

  it('no repite la misma imagen', () => {
    const a = { imagen_url: 'https://a.pe/1.jpg', pagina_url: 'https://a.pe/', pagina_titulo: '', dominio: 'a.pe' };
    expect(combinarImagenes([a], [{ ...a, dominio: 'b.pe' }])).toEqual([a]);
  });

  it('primero las que coinciden con el producto y deja lugar para las libres', () => {
    const coincidentes = Array.from({ length: 10 }, (_, i) => foto(i, 'serper'));
    const libres = intercalar([foto(1, 'pixabay'), foto(2, 'pixabay')], [foto(1, 'openverse'), foto(2, 'openverse')]);
    const fotos = ordenarFotosParaNuevo(coincidentes, libres);
    expect(fotos).toHaveLength(FOTOS_PARA_NUEVO);
    expect(fotos.slice(0, FOTOS_PARA_NUEVO - 3).every((f) => f.fuente === 'serper')).toBe(true);
    expect(fotos.slice(-3).map((f) => f.fuente)).toEqual(['pixabay', 'openverse', 'pixabay']);
  });

  it('si no hay de Google, las libres llenan todo', () => {
    const libres = Array.from({ length: 12 }, (_, i) => foto(i, 'pixabay'));
    expect(ordenarFotosParaNuevo([], libres)).toHaveLength(FOTOS_PARA_NUEVO);
  });

  it('cada foto dice su fuente y su licencia', () => {
    expect(etiquetaDeFuente(foto(1, 'serper'))).toBe('Google · Del sitio de origen');
    expect(etiquetaDeFuente({ fuente: 'pixabay', licencia: 'Licencia de Pixabay' })).toBe('Pixabay · Licencia de Pixabay');
  });

  it('los servicios nuevos se pueden anotar en los costos', () => {
    expect(SERVICIOS_DE_API).toEqual(expect.arrayContaining(['serper', 'pixabay', 'openverse']));
  });
});
