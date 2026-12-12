import { useState } from 'react';

/** Lo que se dibuja en los primeros segundos de la página ya estaba ahí: no "llega". */
const MARGEN_DE_CARGA_MS = 2500;

/**
 * Para lo que el equipo entrega mientras el dueño mira (una ficha nueva, una
 * imagen): la clase que lo hace aparecer una sola vez. Lo que ya estaba al
 * abrir la página no se anima, y al terminar la clase se quita para que no se
 * repita al cambiar de pestaña.
 */
export function useLlegada(clase = 'animate-aparecer') {
  const [llega, setLlega] = useState(() => performance.now() > MARGEN_DE_CARGA_MS);
  return {
    className: llega ? clase : '',
    onAnimationEnd: () => setLlega(false),
  };
}
