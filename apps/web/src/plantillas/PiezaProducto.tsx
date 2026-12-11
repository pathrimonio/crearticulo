import type { Composicion, PropuestaMarca } from '@crearticulo/agents';
import { disenoDeRecorte, estiloDeFoto, formatearPrecio } from '@crearticulo/templates';
import type { ProductoGuardado } from '../servicio/tipos.ts';
import { ProductoRecortado, SOMBRA_DE_ESCENA } from './Recortado.tsx';

/**
 * HU07: la pieza de un producto en la plantilla "Página de catálogo: un
 * producto". La foto es siempre la original del dueño; el encuadre, la luz y
 * el color se aplican con CSS. El nombre y el precio van como texto encima
 * del fondo de la marca, nunca dentro de la imagen.
 */
export function PiezaProducto({ producto, composicion, moneda, marca, recorteUrl, alMoverRecorte, escenaUrl }: {
  producto: ProductoGuardado;
  composicion: Composicion;
  moneda: string;
  /** Hace falta para pintar el fondo de marca de un producto recortado. */
  marca?: Pick<PropuestaMarca, 'paleta'>;
  /** El PNG recortado (o uno de prueba, mientras el dueño elige el fondo). */
  recorteUrl?: string | null;
  /** Mientras el dueño acomoda el recorte, lo puede arrastrar sobre el fondo. */
  alMoverRecorte?: (dx: number, dy: number) => void;
  /** La escena con IA que el dueño eligió como imagen. Gana al recorte. */
  escenaUrl?: string | null;
}) {
  const conFoto = composicion.origen !== 'sin_foto' && producto.foto_url;
  if (conFoto && composicion.escena && escenaUrl) {
    return (
      <figure
        className="relative aspect-square w-full overflow-hidden rounded-md ring-1 ring-black/10"
        aria-label={`Imagen de ${producto.nombre}`}
        data-escena={composicion.escena.id}
      >
        <img src={escenaUrl} alt={`${producto.nombre} en una escena de tu marca`} className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-black/60" style={{ height: `${SOMBRA_DE_ESCENA * 100}%` }} />
        <figcaption className="absolute inset-x-[7%] bottom-[5%] flex items-end justify-between gap-2 text-white">
          <span className="line-clamp-2 text-sm font-semibold leading-tight" style={{ fontFamily: 'var(--fuente-titulos)' }}>
            {producto.nombre}
          </span>
          <span className="shrink-0 rounded px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--color-acento)', color: 'var(--color-sobre-acento)' }}>
            {formatearPrecio(producto.precio, moneda)}
          </span>
        </figcaption>
      </figure>
    );
  }
  const recorte = conFoto && composicion.recorte && recorteUrl && marca ? { ...composicion.recorte, url: recorteUrl } : null;
  if (recorte && marca) {
    const diseno = disenoDeRecorte(recorte.fondo, marca);
    return (
      <figure
        className="relative aspect-square w-full overflow-hidden rounded-md ring-1 ring-black/10"
        aria-label={`Imagen de ${producto.nombre}`}
      >
        <ProductoRecortado url={recorte.url} nombre={producto.nombre} fondo={recorte.fondo} marca={marca} filtro={estiloDeFoto(composicion).filter} posicion={recorte.posicion} alMover={alMoverRecorte} />
        {producto.foto_ilustrativa && <span className="absolute bottom-[25.5%] right-[8.5%] rounded-full bg-black/60 px-2 py-0.5 text-[0.6rem] font-semibold text-white">Imagen ilustrativa</span>}
        <figcaption className="absolute inset-x-[7%] bottom-[5%] flex items-end justify-between gap-2" style={{ color: diseno.textoDeAbajo }}>
          <span className="line-clamp-2 text-sm font-semibold leading-tight" style={{ fontFamily: 'var(--fuente-titulos)' }}>
            {producto.nombre}
          </span>
          <span
            className="shrink-0 rounded px-2 py-0.5 text-xs font-semibold"
            style={recorte.fondo === 'color'
              ? { background: 'var(--color-primario)', color: 'var(--color-sobre-primario)' }
              : { background: 'var(--color-acento)', color: 'var(--color-sobre-acento)' }}
          >
            {formatearPrecio(producto.precio, moneda)}
          </span>
        </figcaption>
      </figure>
    );
  }
  const fondo = `var(--color-${composicion.fondo}, var(--color-fondo))`;
  const sobreFondo = `var(--color-sobre-${composicion.fondo}, var(--color-texto))`;
  return (
    <figure
      className="relative aspect-square w-full overflow-hidden rounded-md ring-1 ring-black/10"
      style={{ background: fondo, color: sobreFondo }}
      aria-label={`Imagen de ${producto.nombre}`}
    >
      <div className="absolute inset-[7%] bottom-[24%] overflow-hidden rounded">
        {conFoto ? (
          <img
            src={producto.foto_url!}
            alt={producto.nombre}
            className="h-full w-full object-cover"
            style={estiloDeFoto(composicion)}
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-6xl"
            style={{ fontFamily: 'var(--fuente-titulos)', background: 'var(--color-secundario)', color: 'var(--color-sobre-secundario)' }}
            aria-hidden="true"
          >
            {producto.nombre.trim().charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      {conFoto && producto.foto_ilustrativa && <span className="absolute bottom-[25.5%] right-[8.5%] rounded-full bg-black/60 px-2 py-0.5 text-[0.6rem] font-semibold text-white">Imagen ilustrativa</span>}
      <figcaption className="absolute inset-x-[7%] bottom-[5%] flex items-end justify-between gap-2">
        <span className="line-clamp-2 text-sm font-semibold leading-tight" style={{ fontFamily: 'var(--fuente-titulos)' }}>
          {producto.nombre}
        </span>
        <span className="shrink-0 rounded px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--color-acento)', color: 'var(--color-sobre-acento)' }}>
          {formatearPrecio(producto.precio, moneda)}
        </span>
      </figcaption>
    </figure>
  );
}
