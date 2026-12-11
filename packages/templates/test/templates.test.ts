import { describe, expect, it } from 'vitest';
import { contraste, PropuestaMarca } from '@crearticulo/agents';
import v1 from '../../../fixtures/demo/respuestas/estratega-v1.json';
import v3 from '../../../fixtures/demo/respuestas/estratega-v3.json';
import { estiloDeFoto, formatearPrecio, urlDeTipografias, variablesDeMarca } from '../src/index.ts';

describe('HU03: la marca se aplica a las plantillas', () => {
  it('genera variables de color y tipografía', () => {
    const variables = variablesDeMarca(PropuestaMarca.parse(v1));
    expect(variables['--color-primario']).toBe('#8C3B2E');
    expect(variables['--color-fondo']).toBe('#FFF8EE');
    expect(variables['--fuente-titulos']).toContain('Fraunces');
    expect(variables['--fuente-cuerpo']).toContain('Nunito');
  });

  it('HU02: el texto sobre cada color de la paleta se lee', () => {
    for (const marca of [v1, v3]) {
      const variables = variablesDeMarca(PropuestaMarca.parse(marca));
      for (const rol of ['primario', 'secundario', 'acento', 'fondo', 'apoyo']) {
        const color = variables[`--color-${rol}`];
        const sobre = variables[`--color-sobre-${rol}`];
        if (!color || !sobre) continue;
        expect(contraste(color, sobre)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('arma el enlace de las 2 tipografías', () => {
    expect(urlDeTipografias({ tipografias: { titulos: 'DM Serif Display', cuerpo: 'DM Sans' } }))
      .toBe('https://fonts.googleapis.com/css2?family=DM+Serif+Display:wght@400;600;700&family=DM+Sans:wght@400;600;700&display=swap');
  });

  it('muestra el precio en soles por defecto y "Consultar precio" si no hay', () => {
    expect(formatearPrecio(45)).toMatch(/S\/\s?45\.00/);
    expect(formatearPrecio(null)).toBe('Consultar precio');
  });
});

describe('HU07: la composición del Diseñador se aplica con CSS sobre la foto original', () => {
  it('una composición neutra deja la foto como está', () => {
    expect(estiloDeFoto({
      encuadre: { centro_x: 0.5, centro_y: 0.5, zoom: 1 },
      ajustes: { brillo: 1, contraste: 1, saturacion: 1, calidez: 0 },
    })).toEqual({
      objectPosition: '50% 50%', transform: 'scale(1)', transformOrigin: '50% 50%',
      filter: 'brightness(1) contrast(1) saturate(1)',
    });
  });

  it('encuadra, acerca y corrige la luz y el color', () => {
    const estilo = estiloDeFoto({
      encuadre: { centro_x: 0.3, centro_y: 0.7, zoom: 1.5 },
      ajustes: { brillo: 1.1, contraste: 1.05, saturacion: 1.2, calidez: 0.1 },
    });
    expect(estilo.objectPosition).toBe('30% 70%');
    expect(estilo.transform).toBe('scale(1.5)');
    expect(estilo.filter).toBe('brightness(1.1) contrast(1.05) saturate(1.2) sepia(0.1)');
    expect(estiloDeFoto({
      encuadre: { centro_x: 0.5, centro_y: 0.5, zoom: 1 },
      ajustes: { brillo: 1, contraste: 1, saturacion: 1, calidez: -0.2 },
    }).filter).toContain('hue-rotate(-8deg)');
  });
});
