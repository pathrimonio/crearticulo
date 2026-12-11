import { useRef, type CSSProperties, type PointerEvent } from 'react';
import type { FondoDeRecorte, PosicionDeRecorte, PropuestaMarca } from '@crearticulo/agents';
import { disenoDeRecorte } from '@crearticulo/templates';

/** Dónde va el producto recortado dentro de su cuadro: igual en la pantalla, los JPG y el PDF. */
export const CAJA_DEL_RECORTE = { x: 0.1, y: 0.07, ancho: 0.8, alto: 0.66 } as const;

/**
 * El corrimiento y el tamaño del producto dentro de su cuadro. El tamaño crece
 * desde el centro de abajo, donde se apoya el producto, igual que en el lienzo.
 */
/** Qué parte de abajo de una escena con IA lleva la sombra para que el texto se lea (pantalla y lienzo). */
export const SOMBRA_DE_ESCENA = 0.38;

export function transformacionDelRecorte(posicion?: PosicionDeRecorte): string | undefined {
  if (!posicion) return undefined;
  const porciento = (v: number) => Math.round(v * 1000) / 10;
  return `translate(${porciento(posicion.x)}%, ${porciento(posicion.y)}%) scale(${posicion.escala})`;
}

/**
 * El producto recortado sobre un fondo de la marca, a pantalla completa de su
 * contenedor (que debe tener position relative). El producto se apoya abajo,
 * con una sombra suave, como en una foto de estudio. Con alMover, el dueño lo
 * arrastra; el corrimiento llega en fracciones de su cuadro.
 */
export function ProductoRecortado({ url, nombre, fondo, marca, filtro, caja = CAJA_DEL_RECORTE, posicion, alMover }: {
  url: string;
  nombre: string;
  fondo: FondoDeRecorte;
  marca: Pick<PropuestaMarca, 'paleta'>;
  filtro?: string;
  caja?: { x: number; y: number; ancho: number; alto: number };
  posicion?: PosicionDeRecorte;
  alMover?: (dx: number, dy: number) => void;
}) {
  const diseno = disenoDeRecorte(fondo, marca);
  const arrastre = useRef<{ x: number; y: number; ancho: number; alto: number } | null>(null);
  const estilo: CSSProperties = {
    left: `${caja.x * 100}%`,
    top: `${caja.y * 100}%`,
    width: `${caja.ancho * 100}%`,
    height: `${caja.alto * 100}%`,
    transform: transformacionDelRecorte(posicion),
    transformOrigin: '50% 100%',
  };

  function empezar(e: PointerEvent<HTMLImageElement>) {
    if (!alMover) return;
    const cuadro = e.currentTarget.getBoundingClientRect();
    const escala = posicion?.escala ?? 1;
    // El rectángulo medido ya trae la escala; el corrimiento se cuenta en el cuadro sin escalar.
    arrastre.current = { x: e.clientX, y: e.clientY, ancho: cuadro.width / escala, alto: cuadro.height / escala };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function mover(e: PointerEvent<HTMLImageElement>) {
    const a = arrastre.current;
    if (!a || !alMover) return;
    alMover((e.clientX - a.x) / a.ancho, (e.clientY - a.y) / a.alto);
    arrastre.current = { ...a, x: e.clientX, y: e.clientY };
  }
  function soltar() {
    arrastre.current = null;
  }

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: diseno.css }} data-fondo={fondo}>
      <img
        src={url}
        alt={nombre}
        draggable={false}
        data-posicion={posicion ? `${posicion.x},${posicion.y},${posicion.escala}` : undefined}
        className={`absolute select-none object-contain object-bottom ${alMover ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
        style={{ ...estilo, filter: `${filtro ?? ''} drop-shadow(0 14px 14px ${diseno.sombra})`.trim() }}
        onPointerDown={alMover ? empezar : undefined}
        onPointerMove={alMover ? mover : undefined}
        onPointerUp={alMover ? soltar : undefined}
        onPointerCancel={alMover ? soltar : undefined}
      />
    </div>
  );
}
