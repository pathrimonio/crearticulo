import { describe, expect, it } from 'vitest';
import {
  buscarProducto,
  completarConFotos,
  encargoAAlta,
  entenderCambio,
  entenderCambioConReglas,
  entenderEncargo,
  entenderEncargoConReglas,
  nombreDeArchivo,
  type ContextoDelCambio,
} from '../src/index.ts';

const contexto: ContextoDelCambio = {
  negocio: 'Dulce Nube',
  rubro: 'pastelería',
  productos: [
    { nombre: 'Torta de chocolate', precio: 45, retirado: false },
    { nombre: 'Cheesecake de maracuyá', precio: 50, retirado: false },
    { nombre: 'Alfajores', precio: 2.5, retirado: false },
  ],
  secciones: ['Tortas', 'Bocaditos'],
  etapa: 'terminado',
};

describe('Jefe de equipo con reglas: la instrucción inicial', () => {
  it('entiende nombre, rubro, ciudad, productos y precios de una frase', () => {
    const e = entenderEncargoConReglas('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50. Mi WhatsApp es 987 654 321, colores rosado y dorado');
    expect(e.negocio.nombre).toBe('Dulce Nube');
    expect(e.negocio.rubro.toLowerCase()).toBe('pastelería');
    expect(e.negocio.frase).toContain('Arequipa');
    expect(e.negocio.whatsapp).toBe('987654321');
    expect(e.negocio.colores).toEqual(['#F4A7B9', '#C9A227']);
    expect(e.productos.map((p) => [p.nombre, p.precio])).toEqual([
      ['Torta de chocolate', 45],
      ['Cheesecake de maracuyá', 50],
      ['Alfajores', 2.5],
    ]);
    expect(e.resumen).toContain('3 productos');
  });

  it('cada foto termina en un producto y se une al que se llama como su archivo', () => {
    const e = entenderEncargoConReglas('Mi tienda "Pequeño Sol", ropa de bebé. Vendo bodys a 25 y gorritos a 15', ['gorritos.jpg', 'IMG_2031.jpg', 'manta-tejida.png']);
    expect(e.negocio.nombre).toBe('Pequeño Sol');
    const fotos = Object.fromEntries(e.productos.map((p) => [p.nombre, p.foto]));
    expect(fotos['Gorritos']).toBe(0);
    expect(fotos['Manta tejida']).toBe(2);
    expect(e.productos).toHaveLength(4);
    expect(e.productos[2]?.foto).toBe(1);
  });

  it('sin productos ni fotos deja uno para que el equipo pueda empezar', () => {
    const e = entenderEncargoConReglas('Hola, tengo una barbería');
    expect(e.productos).toHaveLength(1);
    expect(encargoAAlta(e).alta.negocio.rubro).toBeTruthy();
  });

  it('el alta lleva los colores como marca previa y el número de foto de cada producto', () => {
    const e = entenderEncargoConReglas('Dulce Nube, pastelería. Vendo torta a 45. Colores rosado', ['torta.jpg']);
    const { alta, fotoDe } = encargoAAlta(e);
    expect(alta.negocio.branding_previo?.colores).toEqual(['#F4A7B9']);
    expect(fotoDe).toEqual([0]);
  });
});

describe('Jefe de equipo con reglas: los pedidos de cambio', () => {
  it('reparte varios pedidos en una frase', () => {
    const c = entenderCambioConReglas('sube los alfajores a 3 y agrega brownie a 6, quita el cheesecake', contexto);
    expect(c.acciones).toEqual([
      { tipo: 'cambiar_precio', producto: 'Alfajores', precio: 3 },
      { tipo: 'agregar_producto', nombre: 'Brownie', precio: 6, tipo_oferta: 'producto' },
      { tipo: 'quitar_producto', producto: 'Cheesecake de maracuyá' },
    ]);
    expect(c.mensaje).toContain('Brownie');
  });

  it('entiende avisos, nombres, secciones e imágenes', () => {
    expect(entenderCambioConReglas('pon "Oferta" en la torta', contexto).acciones[0]).toEqual({ tipo: 'poner_insignia', producto: 'Torta de chocolate', insignia: 'Oferta' });
    expect(entenderCambioConReglas('cambia el nombre de alfajores a Alfajores de maicena', contexto).acciones[0]).toEqual({ tipo: 'renombrar', producto: 'Alfajores', nombre: 'Alfajores de maicena' });
    expect(entenderCambioConReglas('mueve los alfajores a la sección tortas', contexto).acciones[0]).toEqual({ tipo: 'mover_de_seccion', producto: 'Alfajores', seccion: 'Tortas' });
    expect(entenderCambioConReglas('otra imagen de la torta con fondo rosado', contexto).acciones[0]).toEqual({ tipo: 'nueva_imagen', producto: 'Torta de chocolate', idea: 'fondo rosado' });
  });

  it('dice qué puede hacer cuando no entiende o piden la marca', () => {
    expect(entenderCambioConReglas('cambia los colores', contexto).acciones[0]?.tipo).toBe('responder');
    expect(entenderCambioConReglas('hola qué tal', contexto).acciones[0]?.tipo).toBe('responder');
  });
});

describe('Jefe de equipo con el modelo', () => {
  const modelo = (respuesta: unknown) => ({ completar: async () => JSON.stringify(respuesta) });

  it('valida la respuesta del encargo y completa las fotos sin asignar', async () => {
    const e = await entenderEncargo(modelo({
      negocio: { nombre: 'Dulce Nube', frase: 'Postres', rubro: 'pastelería' },
      productos: [{ nombre: 'Torta', precio: 45, foto: 3 }],
      resumen: 'Entendí.',
    }), { modo: 'encargo', texto: 'pastelería', fotos: ['a.jpg'], miniaturas: [] });
    expect(e.productos.map((p) => p.foto)).toEqual([null, 0]);
  });

  it('valida las acciones de un cambio', async () => {
    const c = await entenderCambio(modelo({ acciones: [{ tipo: 'cambiar_precio', producto: 'Alfajores', precio: 3 }], mensaje: 'Listo' }), { texto: 'x', contexto });
    expect(c.acciones[0]?.tipo).toBe('cambiar_precio');
    await expect(entenderCambio(modelo({ acciones: [{ tipo: 'borrar_todo' }], mensaje: 'x' }), { texto: 'x', contexto })).rejects.toThrow();
  });
});

describe('ayudas', () => {
  it('encuentra el producto por sus palabras', () => {
    expect(buscarProducto('los alfajores', contexto.productos)?.nombre).toBe('Alfajores');
    expect(buscarProducto('cheesecake', contexto.productos)?.nombre).toBe('Cheesecake de maracuyá');
    expect(buscarProducto('empanada', contexto.productos)).toBeNull();
  });
  it('lee el nombre del archivo', () => {
    expect(nombreDeArchivo('torta-de-chocolate_01.jpg')).toBe('Torta de chocolate');
    expect(nombreDeArchivo('IMG_2031.jpg')).toBe('');
  });
  it('no repite fotos', () => {
    const e = completarConFotos({ negocio: { nombre: 'a', frase: 'b', rubro: 'c', moneda: 'PEN', colores: [] }, productos: [{ nombre: 'x', precio: null, tipo: 'producto', foto: 0 }, { nombre: 'y', precio: null, tipo: 'producto', foto: 0 }], resumen: 'r' }, ['f.jpg']);
    expect(e.productos.map((p) => p.foto)).toEqual([0, null]);
  });
});
