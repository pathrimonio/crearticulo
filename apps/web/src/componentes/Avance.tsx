import { ETAPAS, resumirAvance, type Etapa } from '@crearticulo/agents';
import type { Situacion } from '../servicio/tipos.ts';
import { Boton } from './ui.tsx';

const ICONO = { en_cola: '○', trabajando: '◐', listo: '●', fallo: '!' } as const;

/** Las fases que ve el dueño, cada una con las etapas internas que agrupa. */
const FASES: { nombre: string; etapas: Etapa[] }[] = [
  { nombre: 'Marca', etapas: ['marca', 'aprobacion_marca'] },
  { nombre: 'Fichas', etapas: ['estructura', 'fichas'] },
  { nombre: 'Imágenes', etapas: ['imagenes', 'revision_imagenes'] },
  { nombre: 'Descargas', etapas: ['exportacion', 'terminada'] },
];

/** Dónde está lo que espera al dueño, para llevarlo con un toque. */
const DONDE_REVISAR: Partial<Record<Etapa, { ancla: string; texto: string }>> = {
  aprobacion_marca: { ancla: '#marca', texto: 'Ir a revisar la marca' },
  revision_imagenes: { ancla: '#imagenes', texto: 'Ir a revisar las imágenes' },
  terminada: { ancla: '#descargas', texto: 'Ir a las descargas' },
};

/** US-CRE-12: el dueño ve en vivo en qué paso está cada agente y si algo falló. */
export function Avance({ situacion, alReintentar }: { situacion: Situacion; alReintentar: () => void }) {
  const resumen = resumirAvance(situacion.ejecucion, situacion.pasos);
  const ejecucion = situacion.ejecucion;
  const indice = ejecucion ? ETAPAS.indexOf(ejecucion.etapa) : -1;
  const terminada = ejecucion?.etapa === 'terminada' && ejecucion.estado === 'completada';
  const fallida = ejecucion?.estado === 'fallida';
  const trabajando = ejecucion?.estado === 'activa';
  const revisar = ejecucion && (resumen.esperaAlDueno || terminada) ? DONDE_REVISAR[ejecucion.etapa] : undefined;

  return (
    <section aria-label="Avance" aria-live="polite" className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/10">
      <ol aria-label="Fases de tu catálogo" className="grid grid-cols-4 border-b border-black/5 bg-stone-50 text-[0.7rem] font-semibold sm:text-xs">
        {FASES.map((fase, i) => {
          const desde = ETAPAS.indexOf(fase.etapas[0]!);
          const hasta = ETAPAS.indexOf(fase.etapas[fase.etapas.length - 1]!);
          const lista = terminada ? true : indice > hasta;
          const actual = !terminada && indice >= desde && indice <= hasta;
          return (
            <li
              key={fase.nombre}
              aria-current={actual ? 'step' : undefined}
              className={`relative flex items-center gap-2 px-2 py-3 sm:px-4 ${actual ? 'text-stone-900' : lista ? 'text-emerald-800' : 'text-stone-400'}`}
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] ${
                  lista ? 'bg-emerald-600 text-white' : actual ? (fallida ? 'bg-red-600 text-white' : 'bg-stone-900 text-white') : 'bg-stone-200 text-stone-500'
                }`}
              >
                {lista ? '✓' : i + 1}
              </span>
              <span className="truncate">{fase.nombre}</span>
              <span className="sr-only">{lista ? ' (lista)' : actual ? ' (ahora)' : ' (pendiente)'}</span>
              {actual && <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-0.5 ${fallida ? 'bg-red-600' : 'bg-stone-900'}`} />}
            </li>
          );
        })}
      </ol>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {trabajando && <span aria-hidden="true" className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-amber-500" />}
          <h2 className="text-lg font-semibold">{resumen.titulo}</h2>
          {resumen.esperaAlDueno && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Te toca a ti</span>
          )}
        </div>
        {resumen.lineas.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {resumen.lineas.map((linea) => (
              <li key={linea.id} data-estado={linea.estado} className={`flex gap-2 ${linea.estado === 'fallo' ? 'text-red-700' : 'text-stone-700'}`}>
                <span aria-hidden="true" className={`inline-block w-3 shrink-0 ${linea.estado === 'trabajando' ? 'animate-pulse text-amber-600' : linea.estado === 'listo' ? 'text-emerald-600' : ''}`}>{ICONO[linea.estado]}</span>
                <span>{linea.texto}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {fallida && (
            <Boton tamano="sm" onClick={alReintentar}>Intentar de nuevo</Boton>
          )}
          {revisar && (
            <a href={revisar.ancla} className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-3 py-2 text-sm font-semibold text-white hover:bg-stone-800">
              {revisar.texto} <span aria-hidden="true">↓</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
