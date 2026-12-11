import type { EscenaGuardada } from '@crearticulo/agents';

/**
 * La última idea que el dueño escribió para las escenas de un producto. Queda
 * en el navegador para que al volver la encuentre en el campo, lista para
 * crear otra escena, editarla o borrarla. Sin nada guardado, se usa la idea
 * de su escena más reciente.
 */
type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

export function claveDeIdea(productoId: string): string {
  return `crearticulo:idea-de-escena:${productoId}`;
}

function almacenDelNavegador(): Almacen | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** La idea de la escena más reciente que tuvo una. */
export function ideaDeLaUltimaEscena(escenas: Pick<EscenaGuardada, 'idea'>[]): string {
  return [...escenas].reverse().find((e) => e.idea?.trim())?.idea?.trim() ?? '';
}

/** Lo que escribió la última vez (aunque lo haya borrado); si nunca escribió, la idea de su última escena. */
export function leerIdea(productoId: string, escenas: Pick<EscenaGuardada, 'idea'>[], almacen: Almacen | null = almacenDelNavegador()): string {
  const guardada = almacen?.getItem(claveDeIdea(productoId));
  return guardada ?? ideaDeLaUltimaEscena(escenas);
}

export function guardarIdea(productoId: string, idea: string, almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    almacen?.setItem(claveDeIdea(productoId), idea);
  } catch {
    // Sin espacio o sin permiso: la idea vive solo mientras la página esté abierta.
  }
}
