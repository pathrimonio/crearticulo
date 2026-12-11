import { describe, expect, it } from 'vitest';
import { contraste, PropuestaMarca } from '@crearticulo/agents';
import v1 from '../../../fixtures/demo/respuestas/estratega-v1.json';
import v3 from '../../../fixtures/demo/respuestas/estratega-v3.json';
import { formatearPrecio, urlDeTipografias, variablesDeMarca } from '../src/index.ts';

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
