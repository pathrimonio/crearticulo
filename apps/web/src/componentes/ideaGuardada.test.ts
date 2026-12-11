import { describe, expect, it } from 'vitest';
import { claveDeIdea, guardarIdea, ideaDeLaUltimaEscena, leerIdea } from './ideaGuardada.ts';

function almacen() {
  const datos = new Map<string, string>();
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) };
}

describe('la última idea de las escenas de un producto', () => {
  it('sin nada guardado, propone la idea de la escena más reciente que tuvo una', () => {
    expect(ideaDeLaUltimaEscena([{ idea: 'mesa de madera' }, { idea: ' camión en la carretera ' }, { idea: null }])).toBe('camión en la carretera');
    expect(leerIdea('p1', [], almacen())).toBe('');
  });

  it('lo que escribió el dueño gana, y si lo borró queda vacío al volver', () => {
    const a = almacen();
    guardarIdea('p1', 'frente a la plaza de Arequipa', a);
    expect(leerIdea('p1', [{ idea: 'otra' }], a)).toBe('frente a la plaza de Arequipa');
    guardarIdea('p1', '', a);
    expect(leerIdea('p1', [{ idea: 'otra' }], a)).toBe('');
    expect(leerIdea('p2', [{ idea: 'otra' }], a)).toBe('otra');
    expect(claveDeIdea('p1')).not.toBe(claveDeIdea('p2'));
  });
});
