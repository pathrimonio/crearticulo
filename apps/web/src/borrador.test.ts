import { describe, expect, it } from 'vitest';
import { AltaNegocio } from '@crearticulo/agents';
import { borradorAAlta, borradorVacio, guardarBorrador, leerBorrador } from './borrador.ts';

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
    const borrador = { ...borradorVacio(), nombre: 'Dulce Pacha', productos: [{ nombre: 'Pie de manzana', precio: '48' }] };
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
      productos: [{ nombre: 'Pie', precio: '48,50' }, { nombre: '', precio: '' }, { nombre: 'Torta', precio: '' }],
    });
    const validado = AltaNegocio.parse(alta);
    expect(validado.productos).toEqual([{ nombre: 'Pie', precio: 48.5 }, { nombre: 'Torta', precio: null }]);
    expect(validado.negocio.branding_previo).toBeUndefined();
  });

  it('incluye el branding previo solo si el dueño lo llenó', () => {
    const alta = borradorAAlta({ ...borradorVacio(), nombre: 'a', frase: 'b', rubro: 'c', colores: ['#8C3B2E'], productos: [{ nombre: 'x', precio: '' }] });
    expect(AltaNegocio.parse(alta).negocio.branding_previo?.colores).toEqual(['#8C3B2E']);
  });
});
