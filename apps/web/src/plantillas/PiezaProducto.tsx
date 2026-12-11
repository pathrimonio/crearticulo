import type { Composicion } from '@crearticulo/agents';
import { estiloDeFoto, formatearPrecio } from '@crearticulo/templates';
import type { ProductoGuardado } from '../servicio/tipos.ts';

/**
 * HU07: la pieza de un producto en la plantilla "Página de catálogo: un
 * producto". La foto es siempre la original del dueño; el encuadre, la luz y
 * el color se aplican con CSS. El nombre y el precio van como texto encima
 * del fondo de la marca, nunca dentro de la imagen.
 */
export function PiezaProducto({ producto, composicion, moneda }: {
  producto: ProductoGuardado;
  composicion: Composicion;
  moneda: string;
}) {
  const fondo = `var(--color-${composicion.fondo}, var(--color-fondo))`;
  const sobreFondo = `var(--color-sobre-${composicion.fondo}, var(--color-texto))`;
  const conFoto = composicion.origen !== 'sin_foto' && producto.foto_url;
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
