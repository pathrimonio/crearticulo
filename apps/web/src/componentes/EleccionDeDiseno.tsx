import { useState } from 'react';
import { presentacionPorDefecto, type EstiloDePresentacion } from '@crearticulo/agents';
import { DISENO, DISENOS_DE_CATALOGO, sugerirDisenos, type IdDeDiseno } from '@crearticulo/templates';
import type { EleccionDeEntregas } from '../preferencias.ts';
import { COLORES_NEUTROS, MiniaturaDeDiseno, type ColoresDeMiniatura } from './MiniaturaDeDiseno.tsx';

/** El diseño que queda elegido y cuántos productos van por página, con lo que el dueño eligió o lo que sugiere su equipo. */
export function disenoElegido(eleccion: EleccionDeEntregas, rubro: string, estilo?: EstiloDePresentacion) {
  const delEquipo: IdDeDiseno = estilo ?? presentacionPorDefecto(rubro).estilo;
  const elegido: IdDeDiseno = eleccion.diseno ?? delEquipo;
  const diseno = DISENO[elegido];
  const porPagina = eleccion.paginas && diseno.porPagina.includes(eleccion.paginas) ? eleccion.paginas : diseno.porOmision;
  return { delEquipo, elegido, diseno, porPagina };
}

/**
 * Los diseños del catálogo en PDF: los tres que el equipo sugiere por el
 * rubro y la marca (o todos) y cuántos productos van en cada página. Se usa
 * en "Cambiar lo que recibo", en "Visualizar catálogo" y en la conversación
 * con Catalia; `compacta` es para el ancho de la conversación.
 */
export function EleccionDeDiseno({ eleccion, alCambiar, rubro, estilo, colores = COLORES_NEUTROS, grupo, compacta = false }: {
  eleccion: EleccionDeEntregas;
  alCambiar: (eleccion: EleccionDeEntregas) => void;
  rubro: string;
  /** La presentación que el equipo eligió para la marca; en el pedido todavía no hay. */
  estilo?: EstiloDePresentacion;
  colores?: ColoresDeMiniatura;
  /** Nombre único de los botones de opción, por si hay dos elecciones en la página. */
  grupo: string;
  compacta?: boolean;
}) {
  const [todos, setTodos] = useState(false);
  const { delEquipo, elegido, diseno, porPagina: cantidad } = disenoElegido(eleccion, rubro, estilo);
  const sugeridos = sugerirDisenos({ rubro, estilo: delEquipo });
  const visibles = todos ? [...DISENOS_DE_CATALOGO] : [...new Set([...sugeridos, elegido])];
  // Tocar el del equipo deja que el equipo decida (sigue a la marca si cambia).
  const elegir = (id: IdDeDiseno) => alCambiar({ ...eleccion, diseno: id === delEquipo ? null : id, paginas: 0 });

  return (
    <div className="space-y-3">
      <div className={compacta ? 'grid grid-cols-3 gap-1.5' : 'grid gap-2 sm:grid-cols-3'}>
        {visibles.map((id) => {
          const activo = elegido === id;
          return (
            <label key={id} className={`flex cursor-pointer flex-col gap-1.5 rounded-xl bg-white p-2 ring-1 transition focus-within:ring-2 focus-within:ring-orange-400 ${activo ? 'ring-2 ring-stone-900' : 'ring-stone-200 hover:ring-stone-300'}`}>
              <input type="radio" name={grupo} className="sr-only" checked={activo} onChange={() => elegir(id)} aria-labelledby={`${grupo}-${id}-nombre`} aria-describedby={`${grupo}-${id}-detalle`} />
              <MiniaturaDeDiseno id={id} porPagina={activo ? cantidad : undefined} colores={colores} className={`w-full rounded-md bg-stone-100 ${compacta ? 'p-1' : 'p-1.5'}`} />
              <span className="flex flex-wrap items-center gap-1.5">
                {/* El nombre es solo el título: así el detalle ("precio", "nombre") no se confunde con los campos del pedido. */}
                <span id={`${grupo}-${id}-nombre`} className={`font-semibold leading-tight ${compacta ? 'text-xs' : ''}`}>{DISENO[id].nombre}</span>
                {id === delEquipo && <span className={`rounded-full bg-orange-100 px-2 py-0.5 font-medium text-orange-900 ${compacta ? 'text-[0.65rem]' : 'text-xs'}`}>{estilo ? 'Lo eligió tu equipo' : 'Lo elige tu equipo'}</span>}
              </span>
              <span id={`${grupo}-${id}-detalle`} className={compacta ? 'sr-only' : 'text-xs leading-snug text-stone-600'}>{DISENO[id].detalle}</span>
            </label>
          );
        })}
      </div>
      <button type="button" onClick={() => setTodos((t) => !t)} className="min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-stone-800 underline-offset-2 hover:underline">
        {todos ? 'Ver solo los sugeridos' : `Ver los ${DISENOS_DE_CATALOGO.length} diseños`}
      </button>
      <div role="radiogroup" aria-label="Productos por página" className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Productos por página:</span>
        {diseno.porPagina.map((n) => (
          <label key={n} className={`flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 text-sm ring-1 focus-within:ring-2 focus-within:ring-orange-400 ${cantidad === n ? 'bg-stone-900 font-semibold text-white ring-stone-900' : 'bg-white ring-stone-300 hover:ring-stone-400'}`}>
            <input type="radio" name={`${grupo}-paginas`} aria-label={`${n} por página`} className="sr-only" checked={cantidad === n} onChange={() => alCambiar({ ...eleccion, diseno: eleccion.diseno, paginas: n === diseno.porOmision ? 0 : n })} />
            {n}{n === diseno.porOmision && <span className={cantidad === n ? 'text-stone-300' : 'text-stone-500'}> (sugerido)</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
