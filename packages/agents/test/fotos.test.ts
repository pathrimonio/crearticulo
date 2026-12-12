import { describe, expect, it } from 'vitest';
import {
  busquedasDisponibles,
  busquedasParaNuevosDeHoy,
  consultaParaProductoNuevo,
  TOPE_DIARIO_PARA_NUEVOS,
  CONSULTA_MAXIMA,
  fotosParaProponer,
  mensajeSinFotos,
  TOPE_DE_INTENTOS_DE_FOTOS,
  consultaDeFotos,
  MENSAJE_DE_FOTO,
  PedidoDeFotos,
  problemaDeFotoSubida,
  quedanBusquedas,
  queHacerConFotoNueva,
  TAMANO_MAXIMO_DE_FOTO,
} from '../src/index.ts';

const ID = '7d1b0a3e-0c55-4b8e-9f6e-2f2d3c4b5a69';

describe('fotos para productos sin imagen', () => {
  it('según la etapa, la foto nueva la usa el Diseñador, rehace la imagen o entra lista', () => {
    expect(queHacerConFotoNueva(null)).toBeNull();
    expect(queHacerConFotoNueva({ etapa: 'revision_imagenes', estado: 'cancelada' })).toBeNull();
    expect(queHacerConFotoNueva({ etapa: 'fichas', estado: 'espera_dueno' })).toBe('la_usara_el_disenador');
    expect(queHacerConFotoNueva({ etapa: 'imagenes', estado: 'activa' })).toBe('la_usara_el_disenador');
    expect(queHacerConFotoNueva({ etapa: 'revision_imagenes', estado: 'espera_dueno' })).toBe('rehaciendo');
    expect(queHacerConFotoNueva({ etapa: 'exportacion', estado: 'activa' })).toBe('lista');
    expect(queHacerConFotoNueva({ etapa: 'terminada', estado: 'completada' })).toBe('lista');
    for (const mensaje of Object.values(MENSAJE_DE_FOTO)) expect(mensaje).toMatch(/^Listo\./);
  });

  it('busca con lo que escribió el dueño, o con la marca y el modelo, o con el nombre y el rubro', () => {
    expect(consultaDeFotos({ nombre: 'Torta', es_comercial: false }, 'Pastelería', '  torta de chocolate  ')).toBe('torta de chocolate');
    expect(consultaDeFotos({ nombre: 'Celular', marca_modelo: 'Samsung A15', es_comercial: true }, 'Tecnología')).toBe('Samsung A15 Celular');
    expect(consultaDeFotos({ nombre: 'Torta tres leches', es_comercial: false }, 'Pastelería')).toBe('Torta tres leches Pastelería');
    expect(consultaDeFotos({ nombre: 'x', es_comercial: false }, 'y', 'a'.repeat(300))).toHaveLength(CONSULTA_MAXIMA);
  });

  it('cuenta las búsquedas que quedan, con tope de 3', () => {
    expect(quedanBusquedas(0)).toBe(3);
    expect(quedanBusquedas(2)).toBe(1);
    expect(quedanBusquedas(5)).toBe(0);
  });

  it('solo acepta fotos JPG, PNG o WEBP de hasta 10 MB', () => {
    expect(problemaDeFotoSubida({ type: 'image/jpeg', size: 2000 })).toBeNull();
    expect(problemaDeFotoSubida({ type: 'image/webp', size: TAMANO_MAXIMO_DE_FOTO })).toBeNull();
    expect(problemaDeFotoSubida({ type: 'image/gif', size: 2000 })).toMatch(/JPG, PNG o WEBP/);
    expect(problemaDeFotoSubida({ type: 'image/png', size: TAMANO_MAXIMO_DE_FOTO + 1 })).toMatch(/10 MB/);
    expect(problemaDeFotoSubida({ type: 'image/png', size: 0 })).toMatch(/vacía/);
  });

  it('valida los pedidos a la función de fotos', () => {
    expect(PedidoDeFotos.safeParse({ accion: 'buscar', negocio_id: ID, producto_id: ID }).success).toBe(true);
    expect(PedidoDeFotos.safeParse({ accion: 'buscar', negocio_id: ID, producto_id: ID, consulta: 'a'.repeat(CONSULTA_MAXIMA + 1) }).success).toBe(false);
    expect(PedidoDeFotos.safeParse({ accion: 'usar', negocio_id: ID, imagen_id: ID }).success).toBe(true);
    expect(PedidoDeFotos.safeParse({ accion: 'foto_lista', negocio_id: ID, producto_id: 'no' }).success).toBe(false);
    expect(PedidoDeFotos.safeParse({ accion: 'borrar', negocio_id: ID }).success).toBe(false);
  });
});

describe('búsqueda de fotos sin resultados', () => {
  const foto = (n: number, dominio: string, pagina = true) => ({
    imagen_url: `https://${dominio}/${n}.jpg`,
    pagina_url: pagina ? `https://${dominio}/p` : `https://${dominio}/${n}.jpg`,
    pagina_titulo: '',
    dominio,
  });

  it('una búsqueda que no trajo fotos no se descuenta, pero hay un techo de pedidos', () => {
    expect(busquedasDisponibles([])).toEqual({ hechas: 0, restantes: 3 });
    expect(busquedasDisponibles([{ imagenes: 0 }, { imagenes: 0 }, { imagenes: 0 }])).toEqual({ hechas: 0, restantes: 3 });
    // Las de antes, sin cuántas fotos trajeron, sí cuentan.
    expect(busquedasDisponibles([{ imagenes: null }, { imagenes: 4 }])).toEqual({ hechas: 2, restantes: 1 });
    expect(busquedasDisponibles(Array.from({ length: TOPE_DE_INTENTOS_DE_FOTOS }, () => ({ imagenes: 0 }))).restantes).toBe(0);
  });

  it('propone fotos con página primero, luego de tiendas y al final las sueltas', () => {
    expect(fotosParaProponer({ imagenes: [foto(1, 'blog.com'), foto(2, 'falabella.com.pe')], sueltas: [foto(3, 'cdn.com', false)] }, null)
      .map((f) => f.imagen_url)).toEqual(['https://blog.com/1.jpg']);
    expect(fotosParaProponer({ imagenes: [foto(2, 'falabella.com.pe')], sueltas: [foto(3, 'cdn.com', false)] }, null)
      .map((f) => f.imagen_url)).toEqual(['https://falabella.com.pe/2.jpg']);
    const sueltas = fotosParaProponer({ imagenes: [], sueltas: [foto(3, 'cdn.com', false)] }, null);
    expect(sueltas).toHaveLength(1);
    expect(sueltas[0]).toMatchObject({ origen: 'buscador_web', de_la_marca: false, dominio: 'cdn.com' });
    expect(fotosParaProponer({ imagenes: [] }, null)).toEqual([]);
  });

  it('le dice al dueño qué buscó, qué probar y que no se descontó', () => {
    expect(mensajeSinFotos('Bicicleta verde Jeep Deportes', 2)).toBe(
      'No encontramos fotos de “Bicicleta verde Jeep Deportes”. Prueba con otras palabras, por ejemplo la marca y el modelo, o sube tu foto. Esta búsqueda no se descontó.',
    );
    expect(mensajeSinFotos('x', 0)).toContain('Sube tu foto o créala con IA.');
  });
});

describe('foto al agregar un producto', () => {
  it('busca con el nombre y lo que contó el dueño, y con el rubro si no contó nada', () => {
    expect(consultaParaProductoNuevo('Polo Dri-Fit', 'Polo de manga corta azul para correr', 'Deportes'))
      .toBe('Polo Dri-Fit Polo de manga corta azul para correr');
    expect(consultaParaProductoNuevo('Polo Dri-Fit', '', 'Deportes')).toBe('Polo Dri-Fit Deportes');
    expect(consultaParaProductoNuevo('Polo', 'algo', 'Deportes', '  polo nike azul ')).toBe('polo nike azul');
  });

  it('corta lo que contó en una palabra entera, sin pasar el largo máximo', () => {
    const consulta = consultaParaProductoNuevo('Zapatilla', 'palabra '.repeat(40), 'Deportes');
    expect(consulta.length).toBeLessThanOrEqual(CONSULTA_MAXIMA);
    expect(consulta.endsWith('palabra')).toBe(true);
  });

  it('pide un nombre y solo acepta fotos de direcciones seguras', () => {
    expect(PedidoDeFotos.safeParse({ accion: 'buscar_para_nuevo', negocio_id: ID, nombre: '  ' }).success).toBe(false);
    expect(PedidoDeFotos.safeParse({ accion: 'buscar_para_nuevo', negocio_id: ID, nombre: 'Polo', notas: 'azul' }).success).toBe(true);
    const foto = { imagen_url: 'https://ejemplo.com/a.jpg', pagina_url: 'https://ejemplo.com', pagina_titulo: 'Polo', dominio: 'ejemplo.com' };
    expect(PedidoDeFotos.safeParse({ accion: 'adoptar_encontrada', negocio_id: ID, producto_id: ID, foto }).success).toBe(true);
    expect(PedidoDeFotos.safeParse({ accion: 'adoptar_encontrada', negocio_id: ID, producto_id: ID, foto: { ...foto, imagen_url: 'http://ejemplo.com/a.jpg' } }).success).toBe(false);
  });

  it('deja buscar hasta el tope del día', () => {
    expect(busquedasParaNuevosDeHoy(0)).toBe(TOPE_DIARIO_PARA_NUEVOS);
    expect(busquedasParaNuevosDeHoy(TOPE_DIARIO_PARA_NUEVOS + 2)).toBe(0);
  });
});
