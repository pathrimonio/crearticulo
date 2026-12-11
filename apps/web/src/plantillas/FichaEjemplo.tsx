import { presentacionDe, type PropuestaMarca } from '@crearticulo/agents';
import { formatearPrecio } from '@crearticulo/templates';
import type { NegocioGuardado } from '../servicio/tipos.ts';
import { FichaDeProducto, FotoDeFicha } from './Fichas.tsx';

/**
 * HU03: una ficha de ejemplo con la marca y la presentación que propone el
 * Estratega para el rubro. La descripción real la escribe el Redactor en la
 * siguiente etapa; aquí se muestra el tono.
 */
export function FichaEjemplo({ negocio, marca }: { negocio: NegocioGuardado; marca: PropuestaMarca }) {
  const producto = negocio.productos[0];
  if (!producto) return null;
  const servicio = producto.tipo === 'servicio';
  return (
    <section aria-label="Ficha de ejemplo">
      <FichaDeProducto
        presentacion={presentacionDe(marca, negocio.rubro)}
        ficha={{
          nombre: producto.nombre,
          descripcion: `Así sonará tu marca: ${marca.tono_voz}`,
          caracteristicas: [],
          precio: producto.precio != null ? formatearPrecio(producto.precio, negocio.moneda) : 'Precio a consultar',
          servicio,
          antetitulo: servicio ? `Servicio · ${negocio.rubro}` : negocio.rubro,
          numero: 1,
        }}
        imagen={<FotoDeFicha nombre={producto.nombre} fotoUrl={producto.foto_url} />}
      />
    </section>
  );
}
