import { type EstiloDePresentacion } from '@crearticulo/agents';
import { ENTREGABLES, type EleccionDeEntregas, type Entregable } from '../preferencias.ts';
import { COLORES_NEUTROS, type ColoresDeMiniatura } from '../componentes/MiniaturaDeDiseno.tsx';
import { EleccionDeDiseno } from '../componentes/EleccionDeDiseno.tsx';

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
export function QueRecibir({ eleccion, alCambiar, rubro, estilo, colores = COLORES_NEUTROS, conDiseno = true }: {
  eleccion: EleccionDeEntregas;
  alCambiar: (eleccion: EleccionDeEntregas) => void;
  /** El rubro del negocio, para sugerir los diseños. */
  rubro: string;
  /** La presentación que el equipo eligió para la marca; en el pedido todavía no hay. */
  estilo?: EstiloDePresentacion;
  /** Los colores de la marca para las miniaturas, si ya la hizo. */
  colores?: ColoresDeMiniatura;
  /** false: el diseño del PDF se elige en "Visualizar catálogo", no aquí. */
  conDiseno?: boolean;
}) {
  const marcado = (e: Entregable) => eleccion.entregables.includes(e);
  function alternar(e: Entregable) {
    const entregables = marcado(e) ? eleccion.entregables.filter((x) => x !== e) : ENTREGABLES.filter((x) => x === e || eleccion.entregables.includes(x));
    // Siempre queda algo que entregar.
    if (entregables.length > 0) alCambiar({ ...eleccion, entregables });
  }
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

      {marcado('pdf') && conDiseno && (
        <fieldset className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <legend className="px-1 text-sm font-semibold">¿Cómo quieres tu catálogo en PDF?</legend>
          <p className="text-sm text-stone-600">Tu equipo te sugiere estos para tu negocio, con tus colores y tu logo. Toca uno.</p>
          <EleccionDeDiseno eleccion={eleccion} alCambiar={alCambiar} rubro={rubro} estilo={estilo} colores={colores} grupo="diseno-del-catalogo" />
        </fieldset>
      )}
    </div>
  );
}
