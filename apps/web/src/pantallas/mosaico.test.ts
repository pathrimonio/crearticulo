import { describe, expect, it } from 'vitest';
import { formaDeTarjeta, moverEnGrupo } from './mosaico.ts';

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

describe('moverEnGrupo', () => {
  const todos = ['a', 'b', 'c', 'd', 'e'];
  it('sube y baja un producto dentro de su grupo sin tocar los demás', () => {
    // Grupo: b, d, e (c es de otra sección).
    expect(moverEnGrupo(todos, ['b', 'd', 'e'], 2, 0)).toEqual(['a', 'e', 'c', 'b', 'd']);
    expect(moverEnGrupo(todos, ['b', 'd', 'e'], 0, 1)).toEqual(['a', 'd', 'c', 'b', 'e']);
  });
  it('no cambia nada si el movimiento se sale del grupo', () => {
    expect(moverEnGrupo(todos, ['b', 'd'], 0, 5)).toEqual(todos);
    expect(moverEnGrupo(todos, ['b', 'd'], 1, 1)).toEqual(todos);
  });
});
