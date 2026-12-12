import { describe, expect, it } from 'vitest';
import { alternarFotoElegida, FOTOS_DE_GALERIA, PedidoDeFotos } from '../src/index.ts';

const foto = (n: number) => ({ imagen_url: `https://ejemplo.com/${n}.jpg` });

describe('alternarFotoElegida', () => {
  it('la primera elegida queda primero y las demás se suman en orden', () => {
    expect(alternarFotoElegida(alternarFotoElegida([], foto(1)), foto(2))).toEqual([foto(1), foto(2)]);
  });
  it('tocar una elegida la suelta y la siguiente pasa a principal', () => {
    expect(alternarFotoElegida([foto(1), foto(2)], foto(1))).toEqual([foto(2)]);
  });
  it('no pasa del máximo', () => {
    const llenas = Array.from({ length: FOTOS_DE_GALERIA }, (_, i) => foto(i));
    expect(alternarFotoElegida(llenas, foto(99))).toBe(llenas);
  });
});

describe('PedidoDeFotos adoptar_galeria', () => {
  const base = {
    imagen_url: 'https://ejemplo.com/a.jpg', pagina_url: 'https://ejemplo.com', pagina_titulo: 'A', dominio: 'ejemplo.com',
  };
  const id = '00000000-0000-4000-8000-000000000000';
  it('acepta hasta 3 fotos además de la principal', () => {
    expect(PedidoDeFotos.safeParse({ accion: 'adoptar_galeria', negocio_id: id, producto_id: id, fotos: [base, base, base] }).success).toBe(true);
    expect(PedidoDeFotos.safeParse({ accion: 'adoptar_galeria', negocio_id: id, producto_id: id, fotos: [base, base, base, base] }).success).toBe(false);
  });
});
