import { describe, expect, it } from 'vitest';
import { contraste, FONDOS_DE_RECORTE, PropuestaMarca } from '@crearticulo/agents';
import v1 from '../../../fixtures/demo/respuestas/estratega-v1.json';
import { disenoDeRecorte, lineaDelDegradado, mezclar } from '../src/index.ts';

const marca = PropuestaMarca.parse(v1);

describe('Producto recortado sobre un fondo de la marca', () => {
  it('mezcla colores hex', () => {
    expect(mezclar('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mezclar('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
    expect(mezclar('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mezclar('#fff', '#000', 2)).toBe('#000000');
  });

  it.each(FONDOS_DE_RECORTE)('el fondo %s usa la paleta y el texto de abajo se lee', (fondo) => {
    const diseno = disenoDeRecorte(fondo, marca);
    expect(diseno.css.length).toBeGreaterThan(3);
    expect(contraste(diseno.textoDeAbajo, diseno.colorDeAbajo)).toBeGreaterThanOrEqual(4.5);
  });

  it('el color de acento es el de la marca', () => {
    const acento = marca.paleta.find((c) => c.rol === 'acento')!.hex;
    expect(disenoDeRecorte('color', marca).css).toBe(acento);
  });

  it('la repisa empieza en el mismo punto en CSS y en el lienzo', () => {
    const diseno = disenoDeRecorte('superficie', marca);
    expect(diseno.capa.tipo).toBe('superficie');
    expect(diseno.css).toContain('70%');
  });

  it('el degradado del lienzo cruza el cuadrado como en CSS', () => {
    const { x0, y0, x1, y1 } = lineaDelDegradado(100, 100, 180);
    expect([x0, y0, x1, y1].map((n) => Math.round(n) + 0)).toEqual([50, 0, 50, 100]);
  });
});

describe('Fondos de marca nuevos', () => {
  it('formas, podio, foco, geométrico y textura tienen fondo, adornos y CSS', () => {
    for (const fondo of ['formas', 'podio', 'foco', 'geometrico', 'textura'] as const) {
      expect(FONDOS_DE_RECORTE).toContain(fondo);
      const diseno = disenoDeRecorte(fondo, marca);
      expect(diseno.capa).toBeTruthy();
      expect(diseno.adornos.length).toBeGreaterThan(0);
      expect(diseno.css).toContain('data:image/svg+xml');
    }
    // El de formas lleva círculos, puntos y ondas, como el de la referencia.
    const figuras = disenoDeRecorte('formas', marca).adornos.map((a) => a.tipo);
    expect(figuras).toEqual(expect.arrayContaining(['circulo', 'puntos', 'ondas']));
    expect(disenoDeRecorte('formas', marca).css).toContain('data:image/svg+xml');
  });
});
