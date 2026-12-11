import { describe, expect, it } from 'vitest';
import { CAJA_DEL_RECORTE, transformacionDelRecorte } from './Recortado.tsx';
import { rectanguloDelRecorte } from './lienzo.ts';

const LADO = 1000;
const caja = {
  x: LADO * CAJA_DEL_RECORTE.x,
  y: LADO * CAJA_DEL_RECORTE.y,
  ancho: LADO * CAJA_DEL_RECORTE.ancho,
  alto: LADO * CAJA_DEL_RECORTE.alto,
};

describe('Mover y cambiar el tamaño del producto recortado', () => {
  it('sin posición, el producto queda centrado y apoyado abajo de su cuadro, como antes', () => {
    // Un producto alto: lo limita el alto del cuadro.
    const r = rectanguloDelRecorte(LADO, 200, 400);
    expect(r.alto).toBeCloseTo(caja.alto);
    expect(r.x + r.ancho / 2).toBeCloseTo(caja.x + caja.ancho / 2);
    expect(r.y + r.alto).toBeCloseTo(caja.y + caja.alto);
    expect(rectanguloDelRecorte(LADO, 200, 400, { x: 0, y: 0, escala: 1 })).toEqual(r);
  });

  it('el tamaño crece desde la base y el centro, y el corrimiento se mide en fracciones del cuadro', () => {
    const base = rectanguloDelRecorte(LADO, 400, 200);
    const r = rectanguloDelRecorte(LADO, 400, 200, { x: 0.25, y: -0.1, escala: 1.5 });
    expect(r.ancho).toBeCloseTo(base.ancho * 1.5);
    expect(r.alto).toBeCloseTo(base.alto * 1.5);
    expect(r.x + r.ancho / 2).toBeCloseTo(caja.x + caja.ancho / 2 + 0.25 * caja.ancho);
    expect(r.y + r.alto).toBeCloseTo(caja.y + caja.alto - 0.1 * caja.alto);
  });

  it('la vista en pantalla usa el mismo corrimiento y tamaño que el JPG y el PDF', () => {
    expect(transformacionDelRecorte()).toBeUndefined();
    expect(transformacionDelRecorte({ x: 0.25, y: -0.1, escala: 1.5 })).toBe('translate(25%, -10%) scale(1.5)');
  });
});
