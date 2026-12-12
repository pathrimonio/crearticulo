/** El mosaico del catálogo, a dos columnas en el celular. */

export type FormaDeTarjeta = 'alta' | 'baja' | 'ancha';

/**
 * La forma de cada tarjeta del mosaico. De a tres: una alta con dos bajas al
 * lado, y en el grupo siguiente al revés. Para que no queden huecos, si sobra
 * una va a lo ancho, y si sobran dos van las dos altas, lado a lado.
 */
export function formaDeTarjeta(indice: number, total: number): FormaDeTarjeta {
  const enGrupos = total - (total % 3);
  if (indice >= enGrupos) return total % 3 === 1 ? 'ancha' : 'alta';
  return indice % 6 === 0 || indice % 6 === 4 ? 'alta' : 'baja';
}

/**
 * Mueve un producto dentro de su grupo (una sección o subcategoría) y devuelve
 * el orden de todo el catálogo. Los productos del grupo siguen en los mismos
 * lugares del orden general, solo que en el orden nuevo; los demás no se mueven.
 */
export function moverEnGrupo(todos: string[], grupo: string[], desde: number, hasta: number): string[] {
  if (desde === hasta || desde < 0 || hasta < 0 || desde >= grupo.length || hasta >= grupo.length) return [...todos];
  const nuevo = [...grupo];
  const [movido] = nuevo.splice(desde, 1);
  nuevo.splice(hasta, 0, movido!);
  const delGrupo = new Set(grupo);
  let siguiente = 0;
  return todos.map((id) => (delGrupo.has(id) ? nuevo[siguiente++]! : id));
}

/** Insignias que el dueño puede poner con un toque. */
export const INSIGNIAS_SUGERIDAS = ['Nuevo', 'Oferta', 'Más vendido', 'Últimas unidades', 'Recomendado'] as const;
