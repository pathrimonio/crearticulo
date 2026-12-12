import { ENTREGABLES, type EleccionDeEntregas, type Entregable, type PaginasDelCatalogo } from '../preferencias.ts';

/** Cómo se nombra cada entregable para alguien que no es diseñador. */
export const DATOS_DE_ENTREGABLE: Record<Entregable, { titulo: string; detalle: string; icono: string }> = {
  pdf: { titulo: 'Catálogo en PDF', detalle: 'Para mandar por WhatsApp o imprimir.', icono: '▤' },
  posts: { titulo: 'Posts cuadrados', detalle: 'Una imagen por producto para Instagram y Facebook.', icono: '◼' },
  historias: { titulo: 'Historias', detalle: 'Una imagen vertical por producto para historias y estados de WhatsApp.', icono: '▮' },
  fichas: { titulo: 'Fichas con detalles', detalle: 'Imagen con descripción y características.', icono: '▥' },
  excel: { titulo: 'Lista en Excel', detalle: 'Nombre, precio y sección, para tu inventario o tienda en línea.', icono: '▦' },
  plan: { titulo: 'Plan de la semana', detalle: 'Qué publicar cada día, con su imagen y su texto.', icono: '▣' },
};

/** Una página en miniatura con sus productos, para elegir sin leer. */
function Miniatura({ cuantos }: { cuantos: 2 | 3 | 4 }) {
  return (
    <span aria-hidden="true" className={`grid h-12 w-9 gap-0.5 rounded-sm bg-white p-1 ring-1 ring-stone-300 ${cuantos === 4 ? 'grid-cols-2 grid-rows-2' : cuantos === 3 ? 'grid-rows-3' : 'grid-rows-2'}`}>
      {Array.from({ length: cuantos }, (_, i) => <span key={i} className="rounded-[2px] bg-stone-400" />)}
    </span>
  );
}

/**
 * FIA-9: el dueño marca qué quiere que su equipo le entregue y, si pide el
 * catálogo en PDF, cuántos productos van en cada página. Se usa en el pedido
 * y en "Tu catálogo está listo", para cambiarlo cuando quiera.
 */
export function QueRecibir({ eleccion, alCambiar, delEquipo }: {
  eleccion: EleccionDeEntregas;
  alCambiar: (eleccion: EleccionDeEntregas) => void;
  /** Cuántos productos por página puso el equipo según la marca, si ya la hizo. */
  delEquipo?: 2 | 3 | 4;
}) {
  const marcado = (e: Entregable) => eleccion.entregables.includes(e);
  function alternar(e: Entregable) {
    const entregables = marcado(e) ? eleccion.entregables.filter((x) => x !== e) : ENTREGABLES.filter((x) => x === e || eleccion.entregables.includes(x));
    // Siempre queda algo que entregar.
    if (entregables.length > 0) alCambiar({ ...eleccion, entregables });
  }
  const opcionesDePaginas: { valor: PaginasDelCatalogo; titulo: string }[] = [
    { valor: 0, titulo: delEquipo ? `Como lo armó tu equipo (${delEquipo} por página)` : 'Que lo elija mi equipo' },
    { valor: 2, titulo: '2 productos grandes' },
    { valor: 3, titulo: '3 por página' },
    { valor: 4, titulo: '4 por página' },
  ];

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
        <fieldset className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <legend className="px-1 text-sm font-semibold">¿Cuántos productos van en cada página del PDF?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {opcionesDePaginas.map((o) => (
              <label key={o.valor} className={`flex cursor-pointer items-center gap-2 rounded-lg p-2 text-sm ring-1 focus-within:ring-2 focus-within:ring-orange-400 ${eleccion.paginas === o.valor ? 'bg-white font-semibold ring-stone-900' : 'bg-white/60 ring-stone-200 hover:ring-stone-300'}`}>
                <input type="radio" name="paginas-del-catalogo" className="sr-only" checked={eleccion.paginas === o.valor} onChange={() => alCambiar({ ...eleccion, paginas: o.valor })} />
                {o.valor === 0
                  ? <span aria-hidden="true" className="inline-flex h-12 w-9 items-center justify-center rounded-sm bg-white text-lg ring-1 ring-stone-300">★</span>
                  : <Miniatura cuantos={o.valor} />}
                <span className="leading-tight">{o.titulo}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
