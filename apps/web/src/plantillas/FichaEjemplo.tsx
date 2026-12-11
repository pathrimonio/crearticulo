import type { PropuestaMarca } from '@crearticulo/agents';
import { formatearPrecio } from '@crearticulo/templates';
import type { NegocioGuardado } from '../servicio/tipos.ts';
import { FotoDeProducto } from './PaginaCatalogo.tsx';

/**
 * HU03: una ficha de ejemplo con la marca aplicada. La descripción real la
 * escribe el Redactor en la siguiente etapa; aquí se muestra el tono.
 */
export function FichaEjemplo({ negocio, marca }: { negocio: NegocioGuardado; marca: PropuestaMarca }) {
  const producto = negocio.productos[0];
  if (!producto) return null;
  return (
    <section aria-label="Ficha de ejemplo" className="overflow-hidden rounded-lg shadow-sm ring-1 ring-black/10">
      <FotoDeProducto producto={producto} alto="h-48" />
      <div className="space-y-2 p-6">
        <p className="text-xs uppercase tracking-wide" style={{ color: 'var(--color-primario)' }}>
          {producto.tipo === 'servicio' ? `Servicio · ${negocio.rubro}` : negocio.rubro}
        </p>
        <h2 className="text-2xl font-bold">{producto.nombre}</h2>
        <p className="text-lg font-semibold">{formatearPrecio(producto.precio, negocio.moneda)}</p>
        <p className="text-sm italic opacity-80">Así sonará tu marca: {marca.tono_voz}</p>
        <button
          type="button"
          className="mt-2 rounded-full px-4 py-2 text-sm font-semibold"
          style={{ background: 'var(--color-primario)', color: 'var(--color-sobre-primario)' }}
        >
          Pedir por WhatsApp
        </button>
      </div>
    </section>
  );
}
