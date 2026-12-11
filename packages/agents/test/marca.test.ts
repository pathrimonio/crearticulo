import { describe, expect, it } from 'vitest';
import { contraste, describirErrores, PropuestaMarca, textoLegibleSobre } from '../src/index.ts';
import { respuestas } from './datos.ts';

const base = respuestas.v1;
const conPaleta = (paleta: unknown) => ({ ...base, paleta });

describe('HU02: la marca trae paleta de 4 a 6 colores, 2 tipografías y un tono', () => {
  it('acepta las tres respuestas de ejemplo', () => {
    for (const r of Object.values(respuestas)) {
      expect(PropuestaMarca.safeParse(r).success).toBe(true);
    }
  });

  it('rechaza paletas de 3 y de 7 colores', () => {
    expect(PropuestaMarca.safeParse(conPaleta(base.paleta.slice(0, 3))).success).toBe(false);
    const siete = [...base.paleta, { hex: '#123456', rol: 'apoyo', nombre: 'Uno' }, { hex: '#654321', rol: 'apoyo', nombre: 'Dos' }];
    expect(PropuestaMarca.safeParse(conPaleta(siete)).success).toBe(false);
  });

  it('pide exactamente un color de fondo, uno de texto y uno primario', () => {
    const sinFondo = base.paleta.map((c) => (c.rol === 'fondo' ? { ...c, rol: 'apoyo' } : c));
    const resultado = PropuestaMarca.safeParse(conPaleta(sinFondo));
    expect(resultado.success).toBe(false);
    expect(describirErrores(resultado.error!).join(' ')).toMatch(/rol "fondo"/);
  });

  it('pide 2 tipografías distintas y de la lista disponible', () => {
    expect(PropuestaMarca.safeParse({ ...base, tipografias: { titulos: 'Lato', cuerpo: 'Lato' } }).success).toBe(false);
    expect(PropuestaMarca.safeParse({ ...base, tipografias: { titulos: 'Comic Sans', cuerpo: 'Lato' } }).success).toBe(false);
  });

  it('pide un tono de voz descrito', () => {
    expect(PropuestaMarca.safeParse({ ...base, tono_voz: '' }).success).toBe(false);
  });
});

describe('HU02: el texto sobre la paleta se lee (contraste AA)', () => {
  it('rechaza un texto que no contrasta con el fondo', () => {
    const gris = base.paleta.map((c) => (c.rol === 'texto' ? { ...c, hex: '#BBBBBB' } : c));
    const resultado = PropuestaMarca.safeParse(conPaleta(gris));
    expect(resultado.success).toBe(false);
    expect(describirErrores(resultado.error!).join(' ')).toMatch(/contraste/);
  });

  it('calcula el contraste como WCAG', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  it('siempre encuentra un color de texto legible sobre cualquier color de la paleta', () => {
    for (let i = 0; i < 500; i += 1) {
      const fondo = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')}`;
      expect(contraste(textoLegibleSobre(fondo), fondo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('usa el color de texto de la marca cuando se lee bien', () => {
    expect(textoLegibleSobre('#FFF8EE', '#3A2420')).toBe('#3A2420');
    expect(textoLegibleSobre('#8C3B2E', '#3A2420')).toBe('#FFFFFF');
  });
});
