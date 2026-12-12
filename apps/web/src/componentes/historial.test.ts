import { describe, expect, it } from 'vitest';
import { anotar, atajoDeHistorial, deshacer, historialVacio, PASOS_DEL_HISTORIAL, rehacer, type TeclaPulsada } from './historial.ts';

describe('historial de cambios de una imagen', () => {
  it('deshace y rehace en orden', () => {
    let h = historialVacio<string>();
    h = anotar(h, 'a'); // a → b
    h = anotar(h, 'b'); // b → c
    const uno = deshacer(h, 'c')!;
    expect(uno.valor).toBe('b');
    const dos = deshacer(uno.historial, uno.valor)!;
    expect(dos.valor).toBe('a');
    expect(deshacer(dos.historial, dos.valor)).toBeNull();
    const tres = rehacer(dos.historial, dos.valor)!;
    expect(tres.valor).toBe('b');
    const cuatro = rehacer(tres.historial, tres.valor)!;
    expect(cuatro.valor).toBe('c');
    expect(rehacer(cuatro.historial, cuatro.valor)).toBeNull();
  });

  it('un cambio nuevo borra lo que se había deshecho', () => {
    let h = anotar(historialVacio<number>(), 1);
    h = deshacer(h, 2)!.historial;
    expect(h.futuro).toEqual([2]);
    h = anotar(h, 1);
    expect(h.futuro).toEqual([]);
  });

  it(`guarda como mucho ${PASOS_DEL_HISTORIAL} pasos`, () => {
    let h = historialVacio<number>();
    for (let i = 0; i < PASOS_DEL_HISTORIAL + 10; i += 1) h = anotar(h, i);
    expect(h.pasado).toHaveLength(PASOS_DEL_HISTORIAL);
    expect(h.pasado[0]).toBe(10);
  });
});

describe('atajos de teclado', () => {
  const tecla = (cambio: Partial<TeclaPulsada>): TeclaPulsada => ({ key: 'z', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, target: null, ...cambio });
  const campo = (tagName: string, type?: string) => ({ tagName, type, isContentEditable: false, closest: () => null }) as unknown as EventTarget;

  it('Ctrl o Cmd + Z deshace, con Mayúsculas rehace', () => {
    expect(atajoDeHistorial(tecla({ ctrlKey: true }))).toBe('deshacer');
    expect(atajoDeHistorial(tecla({ metaKey: true }))).toBe('deshacer');
    expect(atajoDeHistorial(tecla({ ctrlKey: true, shiftKey: true, key: 'Z' }))).toBe('rehacer');
    expect(atajoDeHistorial(tecla({ metaKey: true, shiftKey: true, key: 'Z' }))).toBe('rehacer');
    expect(atajoDeHistorial(tecla({ ctrlKey: true, key: 'y' }))).toBe('rehacer');
  });

  it('sin Ctrl ni Cmd, o con otra letra, no hace nada', () => {
    expect(atajoDeHistorial(tecla({}))).toBeNull();
    expect(atajoDeHistorial(tecla({ ctrlKey: true, key: 'x' }))).toBeNull();
    expect(atajoDeHistorial(tecla({ ctrlKey: true, altKey: true }))).toBeNull();
  });

  it('en un campo de texto deja que Ctrl+Z deshaga lo escrito', () => {
    expect(atajoDeHistorial(tecla({ ctrlKey: true, target: campo('TEXTAREA') }))).toBeNull();
    expect(atajoDeHistorial(tecla({ ctrlKey: true, target: campo('INPUT', 'text') }))).toBeNull();
    expect(atajoDeHistorial(tecla({ ctrlKey: true, target: campo('INPUT', 'range') }))).toBe('deshacer');
    expect(atajoDeHistorial(tecla({ ctrlKey: true, target: campo('BUTTON') }))).toBe('deshacer');
  });
});
