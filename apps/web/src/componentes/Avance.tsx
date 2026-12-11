import { resumirAvance } from '@crearticulo/agents';
import type { Situacion } from '../servicio/tipos.ts';

const ICONO = { en_cola: '○', trabajando: '◐', listo: '●', fallo: '!' } as const;

/** US-CRE-12: el dueño ve en vivo en qué paso está cada agente y si algo falló. */
export function Avance({ situacion, alReintentar }: { situacion: Situacion; alReintentar: () => void }) {
  const resumen = resumirAvance(situacion.ejecucion, situacion.pasos);
  return (
    <section aria-label="Avance" aria-live="polite" className="rounded-lg bg-white p-4 ring-1 ring-stone-200">
      <h2 className="font-semibold">{resumen.titulo}</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {resumen.lineas.map((linea) => (
          <li key={linea.id} data-estado={linea.estado} className={linea.estado === 'fallo' ? 'text-red-700' : 'text-stone-700'}>
            <span aria-hidden="true" className={`mr-2 inline-block w-3 ${linea.estado === 'trabajando' ? 'animate-pulse' : ''}`}>{ICONO[linea.estado]}</span>
            {linea.texto}
          </li>
        ))}
      </ul>
      {situacion.ejecucion?.estado === 'fallida' && (
        <button type="button" className="mt-3 rounded-md bg-stone-900 px-3 py-2 text-sm font-semibold text-white" onClick={alReintentar}>
          Intentar de nuevo
        </button>
      )}
    </section>
  );
}
