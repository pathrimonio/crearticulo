import { describe, expect, it } from 'vitest';
import { cajaDelProducto, mascaraPorColorDeFondo, SinContraste } from './rapido.ts';

/** Una foto de prueba: fondo claro y un cuadrado oscuro en el medio. */
function foto(ancho: number, alto: number, producto: { x: number; y: number; lado: number } | null) {
  const px = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      const dentro = producto && x >= producto.x && x < producto.x + producto.lado && y >= producto.y && y < producto.y + producto.lado;
      // El fondo tiene una sombra suave de arriba hacia abajo.
      const tono = dentro ? 60 : 235 - Math.round((y / alto) * 20);
      px.set([tono, dentro ? 30 : tono, dentro ? 20 : tono, 255], i);
    }
  }
  return px;
}

describe('Recorte rápido por el color del fondo', () => {
  it('deja transparente el fondo y opaco el producto', () => {
    const alfa = mascaraPorColorDeFondo(foto(40, 40, { x: 10, y: 12, lado: 18 }), 40, 40);
    expect(alfa[0]).toBe(0);
    expect(alfa[20 * 40 + 20]).toBe(255);
    const caja = cajaDelProducto(alfa, 40, 40, 0);
    expect(caja.x).toBeGreaterThanOrEqual(8);
    expect(caja.x).toBeLessThanOrEqual(10);
    expect(caja.ancho).toBeGreaterThanOrEqual(18);
    expect(caja.ancho).toBeLessThanOrEqual(22);
  });

  it('avisa si no hay nada que separar', () => {
    expect(() => mascaraPorColorDeFondo(foto(20, 20, null), 20, 20)).toThrow(SinContraste);
  });

  it('sin producto, la caja es la foto entera', () => {
    expect(cajaDelProducto(new Uint8ClampedArray(16), 4, 4)).toEqual({ x: 0, y: 0, ancho: 4, alto: 4 });
  });
});
