import { NOMBRE_DE_ETAPA, resumirEquipo, type EstadoDeAyudante, type Etapa, type MiembroDelEquipo } from '@crearticulo/agents';
import { useState } from 'react';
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

/** Cuánto lleno se ve el tramo de cada ayudante en la tira del relevo. */
function llenado(m: MiembroDelEquipo): number {
  if (m.estado === 'listo' || m.estado === 'te_espera' || m.estado === 'fallo') return 1;
  if (m.estado === 'trabajando') return m.cuenta ? Math.max(0.12, m.cuenta.listos / m.cuenta.total) : 0.12;
  return 0;
}

const COLOR_DEL_TRAMO: Record<EstadoDeAyudante, string> = {
  esperando: 'bg-stone-300',
  trabajando: 'bg-amber-500',
  te_espera: 'bg-amber-500',
  listo: 'bg-emerald-600',
  fallo: 'bg-red-600',
};

/**
 * La tira del relevo: un tramo por ayudante. El tramo se llena cuando el
 * ayudante termina y un brillo recorre el del que trabaja ahora, como la posta
 * que pasa de mano en mano. Es decorativa: la lista de abajo dice lo mismo.
 */
function TiraDelRelevo({ miembros, className = '' }: { miembros: MiembroDelEquipo[]; className?: string }) {
  return (
    <div aria-hidden="true" className={`flex gap-1 ${className}`}>
      {miembros.map((m) => (
        <span key={m.id} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200">
          <span
            className={`absolute inset-0 origin-left rounded-full transition-[transform,background-color] duration-500 ease-salida ${COLOR_DEL_TRAMO[m.estado]}`}
            style={{ transform: `scaleX(${llenado(m)})` }}
          />
          {m.estado === 'trabajando' && (
            // Empieza un poco después, cuando el tramo anterior ya se llenó: se ve la posta llegar.
            <span className="absolute inset-y-0 left-0 w-1/2 animate-relevo bg-gradient-to-r from-transparent via-amber-300/90 to-transparent [animation-delay:350ms] [animation-fill-mode:backwards]" />
          )}
          {m.estado === 'te_espera' && <span className="absolute inset-0 animate-respirar rounded-full bg-amber-300" />}
        </span>
      ))}
    </div>
  );
}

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

  const [verDetalle, setVerDetalle] = useState(false);
  // Cuando el equipo terminó, la tarjeta se achica a una línea: el título grande ya lo tiene la entrega.
  const compacto = resumen.terminado && !resumen.hayFallo;

  if (compacto) {
    return (
      <section aria-label="Tu equipo" aria-live="polite" className="rounded-2xl bg-white px-4 py-2.5 shadow-sm ring-1 ring-black/10 sm:px-5">
        <div className="flex animate-aparecer flex-wrap items-center gap-x-3 gap-y-2">
          <span aria-hidden="true" className="inline-flex h-6 w-6 shrink-0 animate-sello items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">✓</span>
          <p className="text-sm font-semibold">Tu equipo terminó los {resumen.miembros.length} pasos</p>
          <TiraDelRelevo miembros={resumen.miembros} className="order-last basis-full sm:order-none sm:min-w-24 sm:flex-1 sm:basis-auto" />
          <button
            type="button"
            aria-expanded={verDetalle}
            aria-controls="detalle-del-equipo"
            onClick={() => setVerDetalle((v) => !v)}
            className="ml-auto min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-100"
          >
            {verDetalle ? 'Ocultar detalle' : 'Ver detalle'}
          </button>
        </div>
        <ListaDelEquipo id="detalle-del-equipo" miembros={resumen.miembros} hidden={!verDetalle} className="mt-3 animate-desvanecer" />
      </section>
    );
  }

  return (
    <section aria-label="Tu equipo" aria-live="polite" className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {trabajando && <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />}
        {/* Cuando cambia lo que pasa, la línea nueva funde en vez de saltar. */}
        <h2 key={resumen.titulo} className="animate-aparecer text-lg font-semibold">{resumen.titulo}</h2>
        {ahora && <p key={ahora} className="animate-aparecer text-sm text-stone-600">{ahora}</p>}
      </div>
      <TiraDelRelevo miembros={resumen.miembros} />
      <ListaDelEquipo miembros={resumen.miembros} />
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

/** Cada ayudante con su estado y lo que hizo, en una tarjeta. */
function ListaDelEquipo({ miembros, id, hidden, className = '' }: { miembros: MiembroDelEquipo[]; id?: string; hidden?: boolean; className?: string }) {
  return (
    // Con el atributo hidden no lleva la clase grid: si la llevara, se seguiría viendo.
    <ol id={id} hidden={hidden} className={`${hidden ? '' : 'grid'} gap-2 sm:grid-cols-2 lg:grid-cols-5 ${className}`}>
      {miembros.map((m, i) => (
        <li
          key={m.id}
          data-estado={m.estado}
          aria-label={m.nombre}
          className={`flex flex-col gap-1.5 rounded-xl p-3 ring-1 transition-[background-color,box-shadow] duration-300 ${m.estado === 'trabajando' || m.estado === 'te_espera' ? 'bg-amber-50/60 ring-amber-300' : m.estado === 'fallo' ? 'bg-red-50 ring-red-200' : 'bg-stone-50 ring-stone-200'}`}
        >
          <div className="flex items-center justify-between gap-2">
            {/* Al terminar, el número se vuelve un visto bueno con un pequeño sello. */}
            <span
              key={m.estado === 'listo' ? 'listo' : 'numero'}
              aria-hidden="true"
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${m.estado === 'listo' ? 'animate-sello bg-emerald-600 text-white' : 'bg-stone-900 text-white'}`}
            >
              {m.estado === 'listo' ? '✓' : i + 1}
            </span>
            <span key={m.estado} className={`inline-flex animate-desvanecer items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${SENAL[m.estado].clase}`}>
              {m.estado === 'trabajando' && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
              {SENAL[m.estado].texto}
            </span>
          </div>
          <p className="font-semibold leading-tight">{m.nombre}</p>
          <p key={m.texto} className={`animate-desvanecer text-sm ${m.estado === 'fallo' ? 'text-red-800' : 'text-stone-600'}`}>{m.texto}</p>
          {m.cuenta && m.estado === 'trabajando' && (
            <span aria-hidden="true" className="mt-auto block h-1.5 overflow-hidden rounded-full bg-stone-200">
              <span className="block h-full origin-left rounded-full bg-amber-500 transition-transform duration-500 ease-salida" style={{ transform: `scaleX(${m.cuenta.listos / m.cuenta.total})` }} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
