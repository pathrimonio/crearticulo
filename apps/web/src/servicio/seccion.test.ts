import { describe, expect, it } from 'vitest';
import { LARGO_DE_SECCION, nombreDeSeccion } from './tipos.ts';

describe('nombreDeSeccion', () => {
  it('quita los espacios de más', () => {
    expect(nombreDeSeccion('  Postres   fríos ')).toBe('Postres fríos');
  });
  it('pide un nombre si está vacío', () => {
    expect(() => nombreDeSeccion('   ')).toThrow('Escribe el nombre de la sección nueva.');
  });
  it('avisa si es muy largo', () => {
    expect(() => nombreDeSeccion('a'.repeat(LARGO_DE_SECCION + 1))).toThrow(`hasta ${LARGO_DE_SECCION} caracteres`);
  });
});
