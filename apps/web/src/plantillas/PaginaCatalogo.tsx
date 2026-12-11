import { formatearPrecio } from '@crearticulo/templates';
import type { NegocioGuardado, ProductoGuardado } from '../servicio/tipos.ts';

/** Foto del producto o, si no hay, un bloque con su inicial en los colores de la marca. */
export function FotoDeProducto({ producto, alto = 'h-32' }: { producto: ProductoGuardado; alto?: string }) {
  if (producto.foto_url) {
    return <img src={producto.foto_url} alt={producto.nombre} className={`${alto} w-full object-cover`} />;
  }
  return (
    <div
      className={`${alto} flex w-full items-center justify-center text-4xl`}
      style={{ background: 'var(--color-secundario)', color: 'var(--color-sobre-secundario)', fontFamily: 'var(--fuente-titulos)' }}
      aria-hidden="true"
    >
      {producto.nombre.trim().charAt(0).toUpperCase()}
    </div>
  );
}

/** HU03: una página de catálogo de muestra con la marca aplicada. El texto va como texto, no dentro de la imagen. */
export function PaginaCatalogo({ negocio }: { negocio: NegocioGuardado }) {
  const muestra = negocio.productos.slice(0, 4);
  return (
    <section aria-label="Página de catálogo de muestra" className="overflow-hidden rounded-lg shadow-sm ring-1 ring-black/10">
      <header className="px-6 py-5" style={{ background: 'var(--color-primario)', color: 'var(--color-sobre-primario)' }}>
        <h2 className="text-2xl font-bold">{negocio.nombre}</h2>
        <p className="text-sm opacity-90">{negocio.frase}</p>
      </header>
      <div className="grid grid-cols-2 gap-4 p-6">
        {muestra.map((producto) => (
          <article key={producto.id} className="overflow-hidden rounded-md" style={{ background: 'var(--color-apoyo, var(--color-fondo))' }}>
            <FotoDeProducto producto={producto} />
            <div className="p-3" style={{ color: 'var(--color-sobre-apoyo, var(--color-texto))' }}>
              {producto.tipo === 'servicio' && <p className="text-xs uppercase tracking-wide opacity-80">Servicio</p>}
              <h3 className="font-semibold leading-tight">{producto.nombre}</h3>
              <p className="mt-1 text-sm font-semibold">
                <span className="rounded px-2 py-0.5" style={{ background: 'var(--color-acento)', color: 'var(--color-sobre-acento)' }}>
                  {formatearPrecio(producto.precio, negocio.moneda)}
                </span>
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
