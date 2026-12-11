import { describe, expect, it } from 'vitest';
import { AltaNegocio, describirErroresDelAlta } from '@crearticulo/agents';
import { borradorAAlta, borradorVacio, guardarBorrador, leerBorrador, leerPrecio } from './borrador.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('HU01: borrador del formulario', () => {
  it('lo que se guarda se recupera igual', () => {
    const almacen = almacenEnMemoria();
    const borrador = { ...borradorVacio(), nombre: 'Dulce Pacha', productos: [{ tipo: 'producto' as const, nombre: 'Pie de manzana', precio: '48' }] };
    guardarBorrador(almacen, borrador);
    expect(leerBorrador(almacen)).toEqual(borrador);
  });

  it('si el borrador está dañado, empieza vacío', () => {
    const almacen = almacenEnMemoria();
    almacen.setItem('crearticulo:borrador-alta', '{no es json');
    expect(leerBorrador(almacen)).toEqual(borradorVacio());
  });

  it('convierte precios con coma y deja fuera las filas vacías', () => {
    const alta = borradorAAlta({
      ...borradorVacio(),
      nombre: 'Dulce Pacha', frase: 'Postres caseros', rubro: 'Repostería',
      productos: [
        { tipo: 'producto', nombre: 'Pie', precio: '48,50' },
        { tipo: 'producto', nombre: '', precio: '' },
        { tipo: 'servicio', nombre: 'Mesa de postres', precio: '' },
      ],
    });
    const validado = AltaNegocio.parse(alta);
    expect(validado.productos).toEqual([
      { tipo: 'producto', nombre: 'Pie', precio: 48.5 },
      { tipo: 'servicio', nombre: 'Mesa de postres', precio: null },
    ]);
    expect(validado.negocio.branding_previo).toBeUndefined();
  });

  it('incluye el branding previo solo si el dueño lo llenó', () => {
    const alta = borradorAAlta({ ...borradorVacio(), nombre: 'a', frase: 'b', rubro: 'c', colores: ['#8C3B2E'], productos: [{ tipo: 'producto', nombre: 'x', precio: '' }] });
    expect(AltaNegocio.parse(alta).negocio.branding_previo?.colores).toEqual(['#8C3B2E']);
  });
});

describe('Precios y errores del alta en español', () => {
  it('lee los precios como los escribe la gente', () => {
    expect(leerPrecio('75')).toBe(75);
    expect(leerPrecio(' 75,50 ')).toBe(75.5);
    expect(leerPrecio('S/ 75')).toBe(75);
    expect(leerPrecio('S/. 1,250.00')).toBe(1250);
    expect(leerPrecio('1.250,00')).toBe(1250);
    expect(leerPrecio('1,250')).toBe(1250);
    expect(leerPrecio('30 soles')).toBe(30);
    expect(leerPrecio('')).toBeNull();
    expect(leerPrecio('   ')).toBeNull();
    expect(Number.isNaN(leerPrecio('a consultar'))).toBe(true);
  });

  it('un borrador viejo sin tipo se lee como producto', () => {
    const almacen = almacenEnMemoria();
    almacen.setItem('crearticulo:borrador-alta', JSON.stringify({ nombre: 'x', productos: [{ nombre: 'Pie', precio: '5' }] }));
    expect(leerBorrador(almacen).productos).toEqual([{ tipo: 'producto', nombre: 'Pie', precio: '5' }]);
  });

  it('un precio que no es número da un mensaje claro en español, con la fila', () => {
    const alta = borradorAAlta({
      ...borradorVacio(),
      nombre: 'Uñas Carla', frase: 'Manicure a domicilio', rubro: 'Belleza',
      productos: [
        { tipo: 'producto', nombre: 'Esmalte', precio: '30' },
        { tipo: 'servicio', nombre: 'Manicure', precio: 'a consultar' },
      ],
    });
    const lectura = AltaNegocio.safeParse(alta);
    expect(lectura.success).toBe(false);
    const mensajes = describirErroresDelAlta(lectura.error!, alta.productos);
    expect(mensajes).toEqual([
      'Servicio 2 (Manicure), precio: Escribe el precio solo con números, por ejemplo 25.50, o déjalo vacío',
    ]);
    expect(mensajes.join(' ')).not.toMatch(/expected|received|nan/i);
  });

  it('los datos que faltan se piden en español y sin rutas técnicas', () => {
    const alta = borradorAAlta(borradorVacio());
    const lectura = AltaNegocio.safeParse(alta);
    const mensajes = describirErroresDelAlta(lectura.error!, alta.productos);
    expect(mensajes).toEqual([
      'Falta el nombre del negocio',
      'Falta la frase del negocio',
      'Falta el rubro',
      'Agrega al menos un producto o servicio',
    ]);
  });

  it('un texto demasiado largo dice dónde y cuánto admite', () => {
    const alta = borradorAAlta({
      ...borradorVacio(),
      nombre: 'a', frase: 'b', rubro: 'c',
      productos: [{ tipo: 'producto', nombre: 'x'.repeat(81), precio: '' }],
    });
    const lectura = AltaNegocio.safeParse(alta);
    expect(describirErroresDelAlta(lectura.error!, alta.productos)).toEqual([
      `Producto 1 (${'x'.repeat(81)}): El nombre del producto o servicio admite hasta 80 caracteres`,
    ]);
  });
});
