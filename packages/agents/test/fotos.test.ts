import { describe, expect, it } from 'vitest';
import {
  CONSULTA_MAXIMA,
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
