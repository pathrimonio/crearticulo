import { describe, expect, it } from 'vitest';
import { formaDeTarjeta } from './mosaico.ts';

const formas = (total: number) => Array.from({ length: total }, (_, i) => formaDeTarjeta(i, total));

describe('formaDeTarjeta', () => {
  it('alterna una alta con dos bajas, de un lado y del otro', () => {
    expect(formas(6)).toEqual(['alta', 'baja', 'baja', 'baja', 'alta', 'baja']);
  });
  it('una sola va a lo ancho', () => {
    expect(formas(1)).toEqual(['ancha']);
    expect(formas(4)).toEqual(['alta', 'baja', 'baja', 'ancha']);
  });
  it('si sobran dos, van las dos altas', () => {
    expect(formas(2)).toEqual(['alta', 'alta']);
    expect(formas(5)).toEqual(['alta', 'baja', 'baja', 'alta', 'alta']);
  });
  it('en dos columnas no deja huecos: las celdas suman filas completas', () => {
    for (let total = 1; total <= 12; total++) {
      const celdas = formas(total).reduce((suma, f) => suma + (f === 'baja' ? 1 : f === 'alta' ? 2 : 4), 0);
      expect(celdas % 2).toBe(0);
    }
  });
});
