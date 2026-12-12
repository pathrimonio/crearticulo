import { useEffect, useRef, type RefObject } from 'react';

/**
 * Lo que se puede deshacer y rehacer mientras el dueño edita una imagen: los
 * estados anteriores (el último es el más reciente) y los que deshizo.
 */
export interface Historial<T> {
  pasado: T[];
  futuro: T[];
}

/** Cuántos pasos atrás se guardan. */
export const PASOS_DEL_HISTORIAL = 30;

export function historialVacio<T>(): Historial<T> {
  return { pasado: [], futuro: [] };
}

/** Antes de un cambio: guarda cómo estaba. Un cambio nuevo borra lo que se había deshecho. */
export function anotar<T>(historial: Historial<T>, antes: T): Historial<T> {
  return { pasado: [...historial.pasado.slice(-(PASOS_DEL_HISTORIAL - 1)), antes], futuro: [] };
}

/** Vuelve un paso atrás. Devuelve el estado al que se vuelve, o null si no hay a dónde. */
export function deshacer<T>(historial: Historial<T>, actual: T): { historial: Historial<T>; valor: T } | null {
  const valor = historial.pasado[historial.pasado.length - 1];
  if (valor === undefined) return null;
  return { historial: { pasado: historial.pasado.slice(0, -1), futuro: [...historial.futuro, actual] }, valor };
}

/** Vuelve a hacer lo último que se deshizo. */
export function rehacer<T>(historial: Historial<T>, actual: T): { historial: Historial<T>; valor: T } | null {
  const valor = historial.futuro[historial.futuro.length - 1];
  if (valor === undefined) return null;
  return { historial: { pasado: [...historial.pasado.slice(-(PASOS_DEL_HISTORIAL - 1)), actual], futuro: historial.futuro.slice(0, -1) }, valor };
}

/** Lo mínimo de un evento de teclado que hace falta para reconocer el atajo. */
export interface TeclaPulsada {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target: EventTarget | null;
}

/** Un campo donde se escribe: ahí Ctrl+Z deshace el texto, no la imagen. */
function esCampoDeTexto(objetivo: EventTarget | null): boolean {
  if (!objetivo || typeof (objetivo as Element).closest !== 'function') return false;
  const elemento = objetivo as HTMLElement;
  if (elemento.isContentEditable) return true;
  const etiqueta = elemento.tagName;
  if (etiqueta === 'TEXTAREA' || etiqueta === 'SELECT') return true;
  if (etiqueta !== 'INPUT') return false;
  const tipo = ((elemento as HTMLInputElement).type || 'text').toLowerCase();
  return !['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset', 'image'].includes(tipo);
}

/** Ctrl o Cmd + Z deshace; con Mayúsculas, o Ctrl + Y, rehace. */
export function atajoDeHistorial(tecla: TeclaPulsada): 'deshacer' | 'rehacer' | null {
  if (!(tecla.ctrlKey || tecla.metaKey) || tecla.altKey) return null;
  if (esCampoDeTexto(tecla.target)) return null;
  const letra = tecla.key.toLowerCase();
  if (letra === 'z') return tecla.shiftKey ? 'rehacer' : 'deshacer';
  if (letra === 'y' && tecla.ctrlKey && !tecla.metaKey && !tecla.shiftKey) return 'rehacer';
  return null;
}

/**
 * Escucha Ctrl/Cmd+Z y Ctrl/Cmd+Mayús+Z para el editor que el dueño tocó o
 * en el que está el foco por última vez, así dos editores en la misma
 * pantalla no se deshacen a la vez.
 */
export function useAtajosDeHistorial(contenedor: RefObject<HTMLElement | null>, acciones: { deshacer: () => void; rehacer: () => void }) {
  const vigentes = useRef(acciones);
  vigentes.current = acciones;
  useEffect(() => {
    let activo = false;
    const marcar = (e: Event) => {
      activo = Boolean(contenedor.current && e.target instanceof Node && contenedor.current.contains(e.target));
    };
    const teclear = (e: KeyboardEvent) => {
      if (!activo || e.defaultPrevented) return;
      const atajo = atajoDeHistorial(e);
      if (!atajo) return;
      e.preventDefault();
      vigentes.current[atajo]();
    };
    document.addEventListener('pointerdown', marcar, true);
    document.addEventListener('focusin', marcar, true);
    window.addEventListener('keydown', teclear);
    return () => {
      document.removeEventListener('pointerdown', marcar, true);
      document.removeEventListener('focusin', marcar, true);
      window.removeEventListener('keydown', teclear);
    };
  }, [contenedor]);
}
