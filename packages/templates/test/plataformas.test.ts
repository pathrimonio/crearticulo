import { describe, expect, it } from 'vitest';
import {
  FORMATOS_DE_PLATAFORMA,
  FORMATO_DE_PLATAFORMA,
  LIMITES,
  PLATAFORMAS,
  armarCatalogoExportable,
  codigoDeArticulo,
  cortar,
  datosClave,
  estructuraInicial,
  estructuraSugerida,
  formatosDe,
  partirEnCarruseles,
  precioParaCatalogo,
  textoDeLlamada,
  textoParaPlataforma,
  textosDelCatalogo,
  tieneEstructuras,
  todosLosProductos,
  type ContextoDeTexto,
  type ProductoExportable,
} from '../src/descargas.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

const catalogo = () => armarCatalogoExportable({ ...catalogoDemo(), pies: null });
const contacto = [
  { red: 'whatsapp' as const, etiqueta: 'WhatsApp', texto: '+51 987 654 321' },
  { red: 'instagram' as const, etiqueta: 'Instagram', texto: '@tienda' },
];
const contexto = (i = 0, extra: Partial<ContextoDeTexto> = {}): ContextoDeTexto => ({
  negocio: { nombre: 'Tienda STS', rubro: 'Tecnología', moneda: 'PEN', contacto },
  codigo: codigoDeArticulo(i),
  llamada: '¡Pídelo por WhatsApp!',
  ...extra,
});
const producto = (cambios: Partial<ProductoExportable> = {}): ProductoExportable => ({
  ...todosLosProductos(catalogo())[0]!,
  ...cambios,
});

describe('US-CRE-22: formatos por plataforma', () => {
  it('cada plataforma tiene sus formatos con la medida oficial', () => {
    for (const p of PLATAFORMAS) expect(formatosDe(p).length).toBeGreaterThan(0);
    expect(FORMATOS_DE_PLATAFORMA).toHaveLength(Object.keys(FORMATO_DE_PLATAFORMA).length);
    const medida = (f: keyof typeof FORMATO_DE_PLATAFORMA): [number, number] => [FORMATO_DE_PLATAFORMA[f].ancho, FORMATO_DE_PLATAFORMA[f].alto];
    expect(medida('ig-post')).toEqual([1080, 1350]);
    expect(medida('ig-historia')).toEqual([1080, 1920]);
    expect(medida('fb-portada')).toEqual([1702, 630]);
    expect(medida('wa-catalogo')).toEqual([1080, 1080]);
    // Google pide al menos 250 × 250 y recomienda 720 × 720.
    expect(Math.min(...medida('maps-producto'))).toBeGreaterThanOrEqual(720);
    // Instagram acepta del 4:5 al 1.91:1 en el feed.
    for (const f of formatosDe('instagram').filter((f) => FORMATO_DE_PLATAFORMA[f].dibujo === 'anuncio')) {
      const [ancho, alto] = medida(f);
      expect(ancho / alto).toBeGreaterThanOrEqual(0.8);
    }
    // Las fotos de Google van sin textos: no se eligen estructuras.
    expect(tieneEstructuras('maps-producto')).toBe(false);
    expect(tieneEstructuras('wa-catalogo')).toBe(true);
  });

  it('parte el catálogo en carruseles de hasta 20', () => {
    const muchos = Array.from({ length: 45 }, (_, i) => i);
    expect(partirEnCarruseles(muchos).map((g) => g.length)).toEqual([20, 20, 5]);
    expect(partirEnCarruseles([])).toEqual([]);
  });

  it('los datos clave salen de las características, sin relleno ni el nombre', () => {
    expect(datosClave({ nombre: 'Kit Básico', caracteristicas: ['Kit básico', 'Ofrecido por Tienda', 'Cámara IP 2MP wifi.', 'Memoria de 128 GB', 'Otro'] }))
      .toEqual(['Cámara IP 2MP wifi', 'Memoria de 128 GB']);
  });

  it('la llamada a la acción del dueño gana; si no, una según el producto', () => {
    expect(textoDeLlamada(null, '  Solicita tu visita técnica gratis ', 'producto', contacto)).toBe('Solicita tu visita técnica gratis');
    expect(textoDeLlamada(null, null, 'producto', contacto)).toBe('¡Pídelo por WhatsApp!');
    expect(textoDeLlamada(null, null, 'producto', [])).toBe('Contáctanos');
    expect(textoDeLlamada(null, null, 'servicio', contacto)).toBe('Reserva tu cita');
    expect(textoDeLlamada('consulta', '', 'producto', contacto)).toBe('Consulta disponibilidad');
    expect(textoDeLlamada(null, 'x'.repeat(80), 'producto', contacto)).toHaveLength(40);
  });
});

describe('US-CRE-22: textos adaptados a cada plataforma', () => {
  it('Instagram: un texto con precio, cómo pedir y hasta 30 hashtags, dentro del límite', () => {
    const largo = producto({ descripcion: 'Muy bueno. '.repeat(400) });
    const { campos, publicacion } = textoParaPlataforma('instagram', largo, contexto(0, { direccion: 'Av. Grau 123' }));
    expect(campos).toEqual([]);
    expect(publicacion!.length).toBeLessThanOrEqual(LIMITES.instagram);
    expect((publicacion!.match(/#/g) ?? []).length).toBeLessThanOrEqual(LIMITES.hashtagsInstagram);
    expect(publicacion).toMatch(/#\w+$/);
    expect(textoParaPlataforma('instagram', producto(), contexto(0, { direccion: 'Av. Grau 123' })).publicacion)
      .toContain('Estamos en Av. Grau 123');
  });

  it('Facebook: campos de la tienda y pocos hashtags', () => {
    const { campos, publicacion } = textoParaPlataforma('facebook', producto({ precio: 65 }), contexto(4));
    expect(campos.map((c) => c.etiqueta)).toEqual(['Título', 'Descripción', 'Precio', 'Código']);
    expect(campos.find((c) => c.etiqueta === 'Precio')!.valor).toBe('65.00 PEN');
    expect(campos.find((c) => c.etiqueta === 'Código')!.valor).toBe('00005');
    expect((publicacion!.match(/#/g) ?? []).length).toBeLessThanOrEqual(LIMITES.hashtagsFacebook);
  });

  it('Google Maps: respeta los largos del perfil y no usa hashtags', () => {
    const p = producto({ nombre: 'Placa madre '.repeat(10), descripcion: 'Texto #oferta '.repeat(200) });
    const { campos, publicacion } = textoParaPlataforma('maps', p, contexto());
    const valor = (etiqueta: string) => campos.find((c) => c.etiqueta === etiqueta)!.valor;
    expect(valor('Nombre del producto').length).toBeLessThanOrEqual(LIMITES.nombreGoogle);
    expect(valor('Descripción').length).toBeLessThanOrEqual(LIMITES.descripcionGoogle);
    expect(publicacion!.length).toBeLessThanOrEqual(LIMITES.publicacionGoogle);
    expect(publicacion).not.toContain('#');
    expect(valor('Botón de la publicación')).toBe('Llamar');
  });

  it('WhatsApp Business: los campos del artículo del catálogo con su código', () => {
    const { campos, publicacion } = textoParaPlataforma('whatsapp', producto({ precio: 120 }), contexto(1, { direccion: 'Galería Central, tienda 45' }));
    expect(publicacion).toBeNull();
    expect(campos.map((c) => c.etiqueta)).toEqual(['Nombre', 'Precio', 'Descripción', 'Código']);
    expect(campos[1]!.valor).toBe('120.00 PEN');
    expect(campos[2]!.valor).toContain('Galería Central');
    expect(campos[3]!.valor).toBe('00002');
  });

  it('el texto del catálogo trae todos los productos con su código', () => {
    const productos = todosLosProductos(catalogo());
    const texto = textosDelCatalogo('whatsapp', productos, (_, i) => contexto(i));
    for (const [i, p] of productos.entries()) expect(texto).toContain(`${codigoDeArticulo(i)} · ${p.nombre}`);
  });

  it('corta en una palabra y sin pasarse', () => {
    expect(cortar('uno dos tres cuatro', 10)).toBe('uno dos…');
    expect(cortar('corto', 10)).toBe('corto');
    expect(precioParaCatalogo(null, 'PEN')).toBe('');
  });
});

describe('US-CRE-22: la estructura que sale primero', () => {
  it('sin notas, la del estilo de la marca', () => {
    expect(estructuraInicial('tecnico')).toBe('editorial');
    expect(estructuraInicial('cercano')).toBe('vibrante');
    expect(estructuraInicial('vitrina')).toBe('oferta');
    expect(estructuraSugerida('wa-catalogo', [], [], 'editorial')).toEqual({ estructura: 'editorial', motivo: 'inicial' });
  });

  it('las notas del dueño mandan sobre las del rubro', () => {
    const propias = [
      { formato: 'wa-catalogo' as const, estructura: 'vibrante' as const, puntaje: 5 as const },
      { formato: 'wa-catalogo' as const, estructura: 'oferta' as const, puntaje: 3 as const },
      { formato: 'ig-post' as const, estructura: 'editorial' as const, puntaje: 5 as const },
    ];
    const rubro = [{ formato: 'wa-catalogo', estructura: 'oferta' as const, promedio: 4.9, votos: 40 }];
    expect(estructuraSugerida('wa-catalogo', propias, rubro)).toEqual({ estructura: 'vibrante', motivo: 'tuyas' });
    // Otro formato: sus notas de ese formato.
    expect(estructuraSugerida('ig-post', propias, rubro).estructura).toBe('editorial');
  });

  it('si lo que calificó no le convenció, prueba una que no haya calificado', () => {
    const propias = [{ formato: 'wa-catalogo' as const, estructura: 'oferta' as const, puntaje: 1 as const }];
    expect(estructuraSugerida('wa-catalogo', propias, [])).toEqual({ estructura: 'vibrante', motivo: 'tuyas' });
  });

  it('sin notas propias, la mejor del rubro, sin dejarse llevar por pocos votos', () => {
    const rubro = [
      { formato: 'wa-catalogo', estructura: 'editorial' as const, promedio: 5, votos: 1 },
      { formato: 'wa-catalogo', estructura: 'oferta' as const, promedio: 4.5, votos: 30 },
      { formato: 'ig-post', estructura: 'vibrante' as const, promedio: 5, votos: 50 },
    ];
    expect(estructuraSugerida('wa-catalogo', [], rubro)).toEqual({ estructura: 'oferta', motivo: 'rubro' });
  });
});
