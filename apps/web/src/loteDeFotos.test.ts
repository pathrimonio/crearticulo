import { describe, expect, it } from 'vitest';
import {
  FOTOS_POR_LOTE,
  SECCION_NUEVA,
  SIN_SECCION,
  costoDelEstilo,
  filaDeLote,
  motivoSinEstilo,
  problemaDeFila,
  productoDeFila,
  revisarFotosDelLote,
  seccionDeFila,
  seccionesNuevas,
} from './loteDeFotos.ts';

const foto = (name: string, type = 'image/jpeg', size = 1000) => ({ name, type, size });

describe('Varias fotos de productos a la vez con Catalia', () => {
  it('acepta las fotos que se pueden subir y dice por qué no las otras', () => {
    const { aceptadas, problemas, sobran } = revisarFotosDelLote([foto('torta.jpg'), foto('pie.gif', 'image/gif'), foto('vacia.png', 'image/png', 0)]);
    expect(aceptadas.map((a) => a.name)).toEqual(['torta.jpg']);
    expect(problemas).toEqual(['pie.gif: sube una foto JPG, PNG o WEBP.', 'vacia.png: la foto está vacía.']);
    expect(sobran).toBe(0);
  });

  it(`toma hasta ${FOTOS_POR_LOTE} fotos por vez y cuenta las que sobran`, () => {
    const muchas = Array.from({ length: FOTOS_POR_LOTE + 3 }, (_, i) => foto(`f${i}.jpg`));
    const { aceptadas, sobran } = revisarFotosDelLote(muchas);
    expect(aceptadas).toHaveLength(FOTOS_POR_LOTE);
    expect(sobran).toBe(3);
  });

  it('pide qué es, la sección y la marca cuando dijo que la sabe', () => {
    const fila = filaDeLote('a', { foto: 'img.jpg' });
    expect(problemaDeFila(fila, 1, true)).toBe('Escribe qué es la foto 2.');
    expect(problemaDeFila({ ...fila, nombre: 'Audífonos' }, 1, true)).toBe('Elige en qué sección va Audífonos.');
    const conSeccion = { ...fila, nombre: 'Audífonos', seccion: 'cat-1' };
    expect(problemaDeFila({ ...conSeccion, precio: 'diez' }, 1, true)).toMatch(/solo con números/);
    expect(problemaDeFila({ ...conSeccion, comercial: true }, 1, true)).toBe('Escribe la marca y el modelo de Audífonos, o elige que no lo sabes.');
    expect(problemaDeFila({ ...conSeccion, comercial: true, marca_modelo: 'JBL Tune 520' }, 1, true)).toBeNull();
    expect(problemaDeFila({ ...conSeccion, comercial: null }, 1, true)).toBeNull();
    expect(problemaDeFila({ ...conSeccion, seccion: SECCION_NUEVA }, 1, true)).toBe('Escribe el nombre de la sección nueva para Audífonos.');
  });

  it('pide de nuevo la foto si se perdió al recargar', () => {
    expect(problemaDeFila(filaDeLote('a', { foto: 'img.jpg', nombre: 'Torta', seccion: SIN_SECCION }), 0, false)).toMatch(/Vuelve a elegir la foto de Torta/);
  });

  it('crea cada sección nueva una sola vez y no repite las que ya existen', () => {
    const filas = [
      filaDeLote('a', { seccion: SECCION_NUEVA, seccion_nueva: 'Postres fríos' }),
      filaDeLote('b', { seccion: SECCION_NUEVA, seccion_nueva: '  postres   fríos ' }),
      filaDeLote('c', { seccion: SECCION_NUEVA, seccion_nueva: 'Tortas' }),
      filaDeLote('d', { seccion: 'cat-1' }),
    ];
    expect(seccionesNuevas(filas, [{ nombre: 'tortas' }])).toEqual(['Postres fríos']);
    const secciones = [{ id: 'cat-1', nombre: 'Tortas' }, { id: 'cat-2', nombre: 'Postres fríos' }];
    expect(filas.map((f) => seccionDeFila(f, secciones))).toEqual(['cat-2', 'cat-2', 'cat-1', 'cat-1']);
    expect(seccionDeFila(filaDeLote('e', { seccion: SIN_SECCION }), secciones)).toBeNull();
  });

  it('arma el producto nuevo con su nombre comercial solo si lo sabe', () => {
    const archivo = new File(['x'], 'cel.jpg', { type: 'image/jpeg' });
    const fila = filaDeLote('a', { nombre: ' Celular ', precio: '699,90', comercial: true, marca_modelo: ' Samsung Galaxy A15 ' });
    expect(productoDeFila(fila, 'cat-1', archivo)).toEqual({
      tipo: 'producto', nombre: 'Celular', precio: 699.9, categoria_id: 'cat-1', marca_modelo: 'Samsung Galaxy A15', foto: archivo,
    });
    expect(productoDeFila({ ...fila, comercial: false }, null, null)).toEqual({ tipo: 'producto', nombre: 'Celular', precio: 699.9, categoria_id: null });
    expect(productoDeFila({ ...fila, tipo: 'servicio' }, null, null).marca_modelo).toBeUndefined();
  });

  it('solo da estilo a fotos con imagen lista y con escenas disponibles', () => {
    const piezas = [{ producto_id: 'p1' }, { producto_id: 'p2' }];
    const lista = { estado: 'lista' as const };
    expect(motivoSinEstilo({ id: 'p3' }, piezas, {})).toBe('Preparando su imagen');
    expect(motivoSinEstilo({ id: 'p2' }, piezas, { p2: [lista, lista, lista] })).toBe('Ya tiene 3 imágenes con IA');
    expect(motivoSinEstilo({ id: 'p1' }, piezas, { p1: [lista] })).toBeNull();
  });

  it('cuenta lo que cuesta el estilo por cada foto', () => {
    expect(costoDelEstilo(3, 'detallado')).toBe('US$ 0.20');
    expect(costoDelEstilo(1, 'maximo')).toBe('US$ 0.13');
  });
});
