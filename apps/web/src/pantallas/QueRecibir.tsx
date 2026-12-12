import { useState } from 'react';
import { presentacionPorDefecto, type EstiloDePresentacion } from '@crearticulo/agents';
import { DISENO, DISENOS_DE_CATALOGO, sugerirDisenos, type IdDeDiseno } from '@crearticulo/templates';
import { ENTREGABLES, type EleccionDeEntregas, type Entregable } from '../preferencias.ts';
import { COLORES_NEUTROS, MiniaturaDeDiseno, type ColoresDeMiniatura } from '../componentes/MiniaturaDeDiseno.tsx';

/** Cómo se nombra cada entregable para alguien que no es diseñador. */
export const DATOS_DE_ENTREGABLE: Record<Entregable, { titulo: string; detalle: string; icono: string }> = {
  pdf: { titulo: 'Catálogo en PDF', detalle: 'Para mandar por WhatsApp o imprimir.', icono: '▤' },
  posts: { titulo: 'Posts cuadrados', detalle: 'Una imagen por producto para Instagram y Facebook.', icono: '◼' },
  historias: { titulo: 'Historias', detalle: 'Una imagen vertical por producto para historias y estados de WhatsApp.', icono: '▮' },
  fichas: { titulo: 'Fichas con detalles', detalle: 'Imagen con descripción y características.', icono: '▥' },
  excel: { titulo: 'Lista en Excel', detalle: 'Nombre, precio y sección, para tu inventario o tienda en línea.', icono: '▦' },
  plan: { titulo: 'Plan de la semana', detalle: 'Qué publicar cada día, con su imagen y su texto.', icono: '▣' },
};

/**
 * FIA-9: el dueño marca qué quiere que su equipo le entregue y, si pide el
 * catálogo en PDF, elige su diseño entre los tres que el equipo le sugiere
 * por su rubro y su marca (o entre todos), y cuántos productos van en cada
 * página de ese diseño. Se usa en el pedido y en "Tu catálogo está listo",
 * para cambiarlo cuando quiera.
 */
export function QueRecibir({ eleccion, alCambiar, rubro, estilo, colores = COLORES_NEUTROS }: {
  eleccion: EleccionDeEntregas;
  alCambiar: (eleccion: EleccionDeEntregas) => void;
  /** El rubro del negocio, para sugerir los diseños. */
  rubro: string;
  /** La presentación que el equipo eligió para la marca; en el pedido todavía no hay. */
  estilo?: EstiloDePresentacion;
  /** Los colores de la marca para las miniaturas, si ya la hizo. */
  colores?: ColoresDeMiniatura;
}) {
  const [todos, setTodos] = useState(false);
  const marcado = (e: Entregable) => eleccion.entregables.includes(e);
  function alternar(e: Entregable) {
    const entregables = marcado(e) ? eleccion.entregables.filter((x) => x !== e) : ENTREGABLES.filter((x) => x === e || eleccion.entregables.includes(x));
    // Siempre queda algo que entregar.
    if (entregables.length > 0) alCambiar({ ...eleccion, entregables });
  }
  // Sin marca todavía, el diseño del equipo es el que corresponde al rubro; luego cambia por el de la marca.
  const delEquipo: IdDeDiseno = estilo ?? presentacionPorDefecto(rubro).estilo;
  const sugeridos = sugerirDisenos({ rubro, estilo: delEquipo });
  const elegido: IdDeDiseno = eleccion.diseno ?? delEquipo;
  const visibles = todos ? [...DISENOS_DE_CATALOGO] : [...new Set([...sugeridos, elegido])];
  const diseno = DISENO[elegido];
  const cantidad = eleccion.paginas && diseno.porPagina.includes(eleccion.paginas) ? eleccion.paginas : diseno.porOmision;
  // Tocar el del equipo deja que el equipo decida (sigue a la marca si cambia).
  const elegir = (id: IdDeDiseno) => alCambiar({ ...eleccion, diseno: id === delEquipo ? null : id, paginas: 0 });

  return (
    <div className="space-y-4">
      <ul className="grid gap-2 sm:grid-cols-2">
        {ENTREGABLES.map((e) => {
          const datos = DATOS_DE_ENTREGABLE[e];
          const unicoMarcado = marcado(e) && eleccion.entregables.length === 1;
          return (
            <li key={e}>
              <label className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 transition ${marcado(e) ? 'bg-orange-50 ring-orange-300' : 'bg-white ring-stone-200 hover:ring-stone-300'}`}>
                {/* El nombre es solo el título: así "Instagram" o "WhatsApp" no se confunden con los campos de contacto. */}
                <input
                  type="checkbox"
                  aria-labelledby={`entregable-${e}`}
                  aria-describedby={`entregable-${e}-detalle`}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-stone-900"
                  checked={marcado(e)}
                  disabled={unicoMarcado}
                  onChange={() => alternar(e)}
                />
                <span aria-hidden="true" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-lg text-stone-700">{datos.icono}</span>
                <span className="min-w-0">
                  <span id={`entregable-${e}`} className="block font-semibold leading-tight">{datos.titulo}</span>
                  <span id={`entregable-${e}-detalle`} className="block text-sm text-stone-600">{datos.detalle}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {marcado('pdf') && (
        <fieldset className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <legend className="px-1 text-sm font-semibold">¿Cómo quieres tu catálogo en PDF?</legend>
          <p className="text-sm text-stone-600">
            {todos ? 'Todos los diseños, siempre con tus colores y tu logo.' : 'Tu equipo te sugiere estos para tu negocio, con tus colores y tu logo. Toca uno.'}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {visibles.map((id) => {
              const activo = elegido === id;
              return (
                <label key={id} className={`flex cursor-pointer flex-col gap-1.5 rounded-xl bg-white p-2 ring-1 transition focus-within:ring-2 focus-within:ring-orange-400 ${activo ? 'ring-2 ring-stone-900' : 'ring-stone-200 hover:ring-stone-300'}`}>
                  <input type="radio" name="diseno-del-catalogo" className="sr-only" checked={activo} onChange={() => elegir(id)} aria-labelledby={`diseno-${id}-nombre`} aria-describedby={`diseno-${id}-detalle`} />
                  <MiniaturaDeDiseno id={id} porPagina={activo ? cantidad : undefined} colores={colores} className="w-full rounded-md bg-stone-100 p-1.5" />
                  <span className="flex flex-wrap items-center gap-1.5">
                    {/* El nombre es solo el título: así el detalle ("precio", "nombre") no se confunde con los campos del pedido. */}
                    <span id={`diseno-${id}-nombre`} className="font-semibold leading-tight">{DISENO[id].nombre}</span>
                    {id === delEquipo && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-900">{estilo ? 'Lo eligió tu equipo' : 'Lo elige tu equipo'}</span>}
                  </span>
                  <span id={`diseno-${id}-detalle`} className="text-xs leading-snug text-stone-600">{DISENO[id].detalle}</span>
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
                <input type="radio" name="paginas-del-catalogo" aria-label={`${n} por página`} className="sr-only" checked={cantidad === n} onChange={() => alCambiar({ ...eleccion, diseno: eleccion.diseno, paginas: n === diseno.porOmision ? 0 : n })} />
                {n}{n === diseno.porOmision && <span className={cantidad === n ? 'text-stone-300' : 'text-stone-500'}> (sugerido)</span>}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
