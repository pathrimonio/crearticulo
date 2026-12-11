import { useEffect, type CSSProperties, type ReactNode } from 'react';
import type { PropuestaMarca } from '@crearticulo/agents';
import { urlDeTipografias, variablesDeMarca } from '@crearticulo/templates';

/** Carga las tipografías de la marca una sola vez por enlace. */
export function useTipografias(marca: Pick<PropuestaMarca, 'tipografias'> | null) {
  const url = marca ? urlDeTipografias(marca) : null;
  useEffect(() => {
    if (!url || document.querySelector(`link[href="${url}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    document.head.appendChild(link);
  }, [url]);
}

/** Envuelve cualquier plantilla con las variables CSS de la marca. */
export function ConMarca({ marca, children, className = '' }: { marca: PropuestaMarca; children: ReactNode; className?: string }) {
  useTipografias(marca);
  return (
    <div className={`marca ${className}`} style={variablesDeMarca(marca) as CSSProperties}>
      {children}
    </div>
  );
}
