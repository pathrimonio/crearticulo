import { describe, expect, it } from 'vitest';
import { domingoDe, guardarEntregas, guardarOferta, guardarRevisarCadaPaso, leerEntregas, leerOferta, NEGOCIO_NUEVO, normalizarEntregas, ofertaVencida, pasarEntregasAlNegocio, revisaCadaPaso, semanaDeUso } from './preferencias.ts';

function almacen() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('Lo que el dueño elige se recuerda en su navegador', () => {
  it('por omisión el equipo sigue solo; revisar cada paso es una elección', () => {
    const a = almacen();
    expect(revisaCadaPaso(a)).toBe(false);
    guardarRevisarCadaPaso(true, a);
    expect(revisaCadaPaso(a)).toBe(true);
    guardarRevisarCadaPaso(false, a);
    expect(revisaCadaPaso(a)).toBe(false);
  });

  it('cuenta las semanas desde la primera vez que vio su plan', () => {
    const a = almacen();
    expect(semanaDeUso('n1', new Date(2026, 11, 14), a)).toBe(0);
    expect(semanaDeUso('n1', new Date(2026, 11, 14), a)).toBe(0);
    expect(semanaDeUso('n1', new Date(2026, 11, 21), a)).toBe(1);
    expect(semanaDeUso('n1', new Date(2027, 0, 4), a)).toBe(3);
    expect(semanaDeUso('n2', new Date(2027, 0, 4), a)).toBe(0);
  });

  it('guarda la oferta hasta el domingo y sabe cuándo venció', () => {
    const a = almacen();
    const hasta = domingoDe(new Date(2026, 11, 16));
    expect(hasta).toBe('2026-12-20');
    expect(domingoDe(new Date(2026, 11, 20))).toBe('2026-12-20');
    guardarOferta('n1', { producto_id: 'p', precio: 39, antes: 45, hasta }, a);
    const oferta = leerOferta('n1', a)!;
    expect(oferta.precio).toBe(39);
    expect(ofertaVencida(oferta, new Date(2026, 11, 20))).toBe(false);
    expect(ofertaVencida(oferta, new Date(2026, 11, 21))).toBe(true);
    guardarOferta('n1', null, a);
    expect(leerOferta('n1', a)).toBeNull();
  });
});

describe('FIA-9: lo que el dueño pide que le entreguen', () => {
  it('sin elegir recibe lo de siempre; lo elegido en el pedido pasa a su negocio', () => {
    const a = almacen();
    expect(leerEntregas('n1', a)).toEqual({ entregables: ['pdf', 'posts', 'historias', 'plan'], diseno: null, paginas: 0 });
    guardarEntregas(NEGOCIO_NUEVO, { entregables: ['excel', 'pdf'], diseno: 'carta', paginas: 10 }, a);
    pasarEntregasAlNegocio('n1', a);
    expect(leerEntregas('n1', a)).toEqual({ entregables: ['pdf', 'excel'], diseno: 'carta', paginas: 10 });
    expect(leerEntregas(NEGOCIO_NUEVO, a).entregables).toEqual(['pdf', 'posts', 'historias', 'plan']);
  });

  it('descarta lo desconocido y nunca queda sin nada que entregar', () => {
    expect(normalizarEntregas({ entregables: ['video', 'plan', 'plan'], paginas: 7 })).toEqual({ entregables: ['plan'], diseno: null, paginas: 0 });
    // Un diseño desconocido vuelve al del equipo; una cantidad que el diseño no ofrece, a la suya.
    expect(normalizarEntregas({ entregables: ['pdf'], diseno: 'otro', paginas: 4 })).toEqual({ entregables: ['pdf'], diseno: null, paginas: 4 });
    expect(normalizarEntregas({ entregables: ['pdf'], diseno: 'mosaico', paginas: 3 })).toEqual({ entregables: ['pdf'], diseno: 'mosaico', paginas: 0 });
    // Lo guardado antes de los diseños (solo la cantidad) se sigue leyendo.
    expect(normalizarEntregas({ entregables: ['pdf'], paginas: 2 })).toEqual({ entregables: ['pdf'], diseno: null, paginas: 2 });
    expect(normalizarEntregas({ entregables: [] }).entregables.length).toBeGreaterThan(0);
  });
});
