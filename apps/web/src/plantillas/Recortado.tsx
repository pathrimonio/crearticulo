import type { CSSProperties } from 'react';
import type { FondoDeRecorte, PropuestaMarca } from '@crearticulo/agents';
import { disenoDeRecorte } from '@crearticulo/templates';

/** Dónde va el producto recortado dentro de su cuadro: igual en la pantalla, los JPG y el PDF. */
export const CAJA_DEL_RECORTE = { x: 0.1, y: 0.07, ancho: 0.8, alto: 0.66 } as const;

/**
 * El producto recortado sobre un fondo de la marca, a pantalla completa de su
 * contenedor (que debe tener position relative). El producto se apoya abajo,
 * con una sombra suave, como en una foto de estudio.
 */
export function ProductoRecortado({ url, nombre, fondo, marca, filtro, caja = CAJA_DEL_RECORTE }: {
  url: string;
  nombre: string;
  fondo: FondoDeRecorte;
  marca: Pick<PropuestaMarca, 'paleta'>;
  filtro?: string;
  caja?: { x: number; y: number; ancho: number; alto: number };
}) {
  const diseno = disenoDeRecorte(fondo, marca);
  const estilo: CSSProperties = {
    left: `${caja.x * 100}%`,
    top: `${caja.y * 100}%`,
    width: `${caja.ancho * 100}%`,
    height: `${caja.alto * 100}%`,
  };
  return (
    <div className="absolute inset-0" style={{ background: diseno.css }} data-fondo={fondo}>
      <img
        src={url}
        alt={nombre}
        className="absolute object-contain object-bottom"
        style={{ ...estilo, filter: `${filtro ?? ''} drop-shadow(0 14px 14px ${diseno.sombra})`.trim() }}
      />
    </div>
  );
}
