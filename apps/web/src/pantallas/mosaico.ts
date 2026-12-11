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
