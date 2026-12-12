import { describe, expect, it } from 'vitest';
import { leerListaDeProductos, nombreDesdeArchivo } from './listaDeProductos.ts';

describe('leerListaDeProductos', () => {
  it('lee un producto por línea, con descripción y precio si los trae', () => {
    const lista = leerListaDeProductos([
      '1. Pan de masa madre - Horneado cada mañana, 800 g - S/ 12',
      '• Ciabatta: con aceite de oliva 8.50',
      '',
      'Torta de chocolate, con fudge y nueces, 75',
      'Empanada de carne',
    ].join('\n'));
    expect(lista).toEqual([
      { nombre: 'Pan de masa madre', descripcion: 'Horneado cada mañana, 800 g', precio: '12' },
      { nombre: 'Ciabatta', descripcion: 'con aceite de oliva', precio: '8.50' },
      { nombre: 'Torta de chocolate', descripcion: 'con fudge y nueces', precio: '75' },
      { nombre: 'Empanada de carne', descripcion: '', precio: '' },
    ]);
  });

  it('lee columnas pegadas desde Excel', () => {
    expect(leerListaDeProductos('Casco negro\tTalla M, con visor\t250\nGuantes\t\t45,90')).toEqual([
      { nombre: 'Casco negro', descripcion: 'Talla M, con visor', precio: '250' },
      { nombre: 'Guantes', descripcion: '', precio: '45.90' },
    ]);
  });

  it('no toma como precio un número que es parte del nombre', () => {
    expect(leerListaDeProductos('Samsung Galaxy A15')[0]).toEqual({ nombre: 'Samsung Galaxy A15', descripcion: '', precio: '' });
  });
});

describe('nombreDesdeArchivo', () => {
  it('usa el nombre del archivo cuando dice qué es', () => {
    expect(nombreDesdeArchivo('torta-de-chocolate.jpg')).toBe('Torta de chocolate');
    expect(nombreDesdeArchivo('pan_masa_madre (2).PNG')).toBe('Pan masa madre');
  });

  it('deja el nombre vacío con los nombres que pone el celular', () => {
    expect(nombreDesdeArchivo('IMG_20261211_181052.jpg')).toBe('');
    expect(nombreDesdeArchivo('WhatsApp Image 2026-12-11 at 18.10.52.jpeg')).toBe('');
    expect(nombreDesdeArchivo('20261211_181052.heic')).toBe('');
  });
});
