import { ETAPAS, resumirAvance, type Etapa } from '@crearticulo/agents';
import type { Situacion } from '../servicio/tipos.ts';
import { Boton } from './ui.tsx';

const ICONO = { en_cola: '○', trabajando: '◐', listo: '●', fallo: '!' } as const;

/** Las partes del panel, que el dueño abre como pestañas. */
export type Seccion = 'marca' | 'catalogo' | 'imagenes' | 'descargas' | 'costos';

/** Las fases que ve el dueño, cada una con las etapas internas que agrupa y la parte del panel donde se trabaja. */
export const FASES: { seccion: Exclude<Seccion, 'costos'>; nombre: string; etapas: Etapa[] }[] = [
  { seccion: 'marca', nombre: 'Marca', etapas: ['marca', 'aprobacion_marca'] },
  { seccion: 'catalogo', nombre: 'Catálogo', etapas: ['estructura', 'fichas'] },
  { seccion: 'imagenes', nombre: 'Imágenes', etapas: ['imagenes', 'revision_imagenes'] },
  { seccion: 'descargas', nombre: 'Descargas', etapas: ['exportacion', 'terminada'] },
];

export type EstadoDeFase = 'lista' | 'actual' | 'pendiente';

/** Si cada fase está lista, es la de ahora o todavía no llega. */
export function estadoDeFase(situacion: Situacion, fase: (typeof FASES)[number]): EstadoDeFase {
  const ejecucion = situacion.ejecucion;
  const indice = ejecucion ? ETAPAS.indexOf(ejecucion.etapa) : -1;
  if (ejecucion?.etapa === 'terminada' && ejecucion.estado === 'completada') return 'lista';
  const desde = ETAPAS.indexOf(fase.etapas[0]!);
  const hasta = ETAPAS.indexOf(fase.etapas[fase.etapas.length - 1]!);
  if (indice > hasta) return 'lista';
  return indice >= desde ? 'actual' : 'pendiente';
}

/** La parte del panel de la fase en curso: es la que se abre sola. */
export function seccionActual(situacion: Situacion): Exclude<Seccion, 'costos'> {
  const etapa = situacion.ejecucion?.etapa;
  return FASES.find((f) => etapa && f.etapas.includes(etapa))?.seccion ?? 'marca';
}

/** Dónde está lo que espera al dueño, para llevarlo con un toque. */
const DONDE_REVISAR: Partial<Record<Etapa, { seccion: Seccion; texto: string }>> = {
  aprobacion_marca: { seccion: 'marca', texto: 'Ir a revisar la marca' },
  fichas: { seccion: 'catalogo', texto: 'Ir a revisar las fichas' },
  revision_imagenes: { seccion: 'imagenes', texto: 'Ir a revisar las imágenes' },
  terminada: { seccion: 'descargas', texto: 'Ir a las descargas' },
};

/** US-CRE-12: el dueño ve en vivo en qué paso está cada agente y si algo falló. */
export function Avance({ situacion, seccionVisible, alReintentar, alIr }: {
  situacion: Situacion;
  /** La parte que el dueño tiene abierta: si ya está ahí, no se le ofrece ir. */
  seccionVisible: Seccion;
  alReintentar: () => void;
  alIr: (seccion: Seccion) => void;
}) {
  const resumen = resumirAvance(situacion.ejecucion, situacion.pasos);
  const ejecucion = situacion.ejecucion;
  const terminada = ejecucion?.etapa === 'terminada' && ejecucion.estado === 'completada';
  const fallida = ejecucion?.estado === 'fallida';
  const trabajando = ejecucion?.estado === 'activa';
  const revisar = ejecucion && (resumen.esperaAlDueno || terminada) ? DONDE_REVISAR[ejecucion.etapa] : undefined;

  return (
    <section aria-label="Avance" aria-live="polite" className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-5">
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
      {(fallida || (revisar && revisar.seccion !== seccionVisible)) && (
        <div className="flex flex-wrap gap-2">
          {fallida && <Boton tamano="sm" onClick={alReintentar}>Intentar de nuevo</Boton>}
          {revisar && revisar.seccion !== seccionVisible && (
            <Boton tamano="sm" onClick={() => alIr(revisar.seccion)}>{revisar.texto}</Boton>
          )}
        </div>
      )}
    </section>
  );
}
