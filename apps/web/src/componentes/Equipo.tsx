import { NOMBRE_DE_ETAPA, resumirEquipo, type EstadoDeAyudante, type Etapa } from '@crearticulo/agents';
import type { Situacion } from '../servicio/tipos.ts';
import type { Seccion } from './Avance.tsx';
import { Boton } from './ui.tsx';

const SENAL: Record<EstadoDeAyudante, { texto: string; clase: string }> = {
  esperando: { texto: 'En espera', clase: 'bg-stone-100 text-stone-600' },
  trabajando: { texto: 'Trabajando', clase: 'bg-amber-100 text-amber-900' },
  te_espera: { texto: 'Te toca a ti', clase: 'bg-amber-200 text-amber-950' },
  listo: { texto: 'Listo', clase: 'bg-emerald-100 text-emerald-900' },
  fallo: { texto: 'No pudo terminar', clase: 'bg-red-100 text-red-800' },
};

/** Dónde está lo que espera al dueño, si revisa cada paso, para llevarlo con un toque. */
const DONDE_REVISAR: Partial<Record<Etapa, { seccion: Seccion; texto: string }>> = {
  aprobacion_marca: { seccion: 'marca', texto: 'Ir a revisar la marca' },
  fichas: { seccion: 'catalogo', texto: 'Ir a revisar las fichas' },
  revision_imagenes: { seccion: 'imagenes', texto: 'Ir a revisar las imágenes' },
};

/**
 * El equipo de agentes que trabaja para el dueño, en palabras simples: quién
 * hace qué ahora, qué dejó listo y a quién se lo pasó. Si algo falla, el dueño
 * pide intentarlo de nuevo con un toque.
 */
export function Equipo({ situacion, automatico, seccionVisible, alReintentar, alIr }: {
  situacion: Situacion;
  /** El equipo sigue solo, sin esperar al dueño. */
  automatico: boolean;
  /** La parte que el dueño tiene abierta: si ya está ahí, no se le ofrece ir. */
  seccionVisible: Seccion | null;
  alReintentar: () => void;
  alIr: (seccion: Seccion) => void;
}) {
  const resumen = resumirEquipo(situacion.ejecucion, situacion.pasos, { automatico });
  const ejecucion = situacion.ejecucion;
  const trabajando = ejecucion?.estado === 'activa' || (automatico && resumen.esperaAlDueno);
  const revisar = !automatico && ejecucion && resumen.esperaAlDueno ? DONDE_REVISAR[ejecucion.etapa] : undefined;
  // Lo que pasa ahora, dicho en una línea; mientras sigue solo, una espera breve no se anuncia.
  const ahora = ejecucion && !resumen.terminado && !resumen.hayFallo && !(automatico && resumen.esperaAlDueno)
    ? NOMBRE_DE_ETAPA[ejecucion.etapa]
    : null;

  return (
    <section aria-label="Tu equipo" aria-live="polite" className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {trabajando && <span aria-hidden="true" className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-amber-500" />}
        <h2 className="text-lg font-semibold">{resumen.titulo}</h2>
        {ahora && <p className="text-sm text-stone-600">{ahora}</p>}
      </div>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {resumen.miembros.map((m, i) => (
          <li
            key={m.id}
            data-estado={m.estado}
            aria-label={m.nombre}
            className={`flex flex-col gap-1.5 rounded-xl p-3 ring-1 ${m.estado === 'trabajando' || m.estado === 'te_espera' ? 'bg-amber-50/60 ring-amber-300' : m.estado === 'fallo' ? 'bg-red-50 ring-red-200' : 'bg-stone-50 ring-stone-200'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span aria-hidden="true" className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${m.estado === 'listo' ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white'}`}>
                {m.estado === 'listo' ? '✓' : i + 1}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${SENAL[m.estado].clase} ${m.estado === 'trabajando' ? 'animate-pulse' : ''}`}>{SENAL[m.estado].texto}</span>
            </div>
            <p className="font-semibold leading-tight">{m.nombre}</p>
            <p className={`text-sm ${m.estado === 'fallo' ? 'text-red-800' : 'text-stone-600'}`}>{m.texto}</p>
            {m.cuenta && m.estado === 'trabajando' && (
              <span aria-hidden="true" className="mt-auto block h-1.5 overflow-hidden rounded-full bg-stone-200">
                <span className="block h-full rounded-full bg-amber-500 transition-all" style={{ width: `${Math.round((m.cuenta.listos / m.cuenta.total) * 100)}%` }} />
              </span>
            )}
          </li>
        ))}
      </ol>
      {(resumen.hayFallo || (revisar && revisar.seccion !== seccionVisible)) && (
        <div className="flex flex-wrap gap-2">
          {resumen.hayFallo && <Boton tamano="sm" onClick={alReintentar}>Intentar de nuevo</Boton>}
          {revisar && revisar.seccion !== seccionVisible && (
            <Boton tamano="sm" onClick={() => alIr(revisar.seccion)}>{revisar.texto}</Boton>
          )}
        </div>
      )}
    </section>
  );
}
