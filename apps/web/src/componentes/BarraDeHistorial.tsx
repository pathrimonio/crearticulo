import { Boton } from './ui.tsx';

/**
 * Deshacer, rehacer y volver al original, encima de la imagen que se edita,
 * como en Canva o Photoshop. También responden a Ctrl/Cmd+Z y Ctrl/Cmd+Mayús+Z.
 */
export function BarraDeHistorial({ nombre, puedeDeshacer, puedeRehacer, alDeshacer, alRehacer, original, ocupado = false }: {
  /** De qué imagen es la barra, para quien usa un lector de pantalla. */
  nombre: string;
  puedeDeshacer: boolean;
  puedeRehacer: boolean;
  alDeshacer: () => void;
  alRehacer: () => void;
  /** Volver a la imagen como estaba antes de editarla. Sin esto no se muestra. */
  original?: { disponible: boolean; alVolver: () => void };
  ocupado?: boolean;
}) {
  return (
    <div role="toolbar" aria-label={`Historial de cambios de ${nombre}`} className="flex flex-wrap items-center gap-1.5">
      <Boton
        tamano="sm"
        variante="secundario"
        disabled={!puedeDeshacer || ocupado}
        onClick={alDeshacer}
        aria-keyshortcuts="Control+Z Meta+Z"
        title="Deshacer (Ctrl+Z)"
        icono={<span aria-hidden="true">↶</span>}
      >
        Deshacer
      </Boton>
      <Boton
        tamano="sm"
        variante="secundario"
        disabled={!puedeRehacer || ocupado}
        onClick={alRehacer}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        title="Rehacer (Ctrl+Mayús+Z)"
        icono={<span aria-hidden="true">↷</span>}
      >
        Rehacer
      </Boton>
      {original && (
        <Boton
          tamano="sm"
          variante="fantasma"
          disabled={!original.disponible || ocupado}
          onClick={original.alVolver}
          icono={<span aria-hidden="true">⟲</span>}
        >
          Volver al original
        </Boton>
      )}
    </div>
  );
}
