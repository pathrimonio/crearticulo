import { useRef, type KeyboardEvent } from 'react';
import type { EstadoDeFase, Seccion } from './Avance.tsx';

export interface Pestana {
  seccion: Seccion;
  nombre: string;
  /** El número de la fase; Costos no tiene. */
  numero?: number;
  estado?: EstadoDeFase;
  /** Una fase que todavía no llega no tiene nada que mostrar. */
  disponible: boolean;
  /** La fase espera algo del dueño. */
  teToca?: boolean;
  fallo?: boolean;
}

export const idDePestana = (s: Seccion) => `pestana-${s}`;
export const idDePanel = (s: Seccion) => `panel-${s}`;

const TEXTO_DE_ESTADO: Record<EstadoDeFase, string> = { lista: ' (lista)', actual: ' (ahora)', pendiente: ' (pendiente)' };

/**
 * Las fases del catálogo y los costos como pestañas: el dueño ve solo la parte
 * que eligió. En el celular cada pestaña lleva el número arriba y el nombre
 * abajo, para que las cinco quepan sin moverse de lado.
 */
export function Pestanas({ pestanas, visible, alElegir }: {
  pestanas: Pestana[];
  visible: Seccion;
  alElegir: (seccion: Seccion) => void;
}) {
  const botones = useRef(new Map<Seccion, HTMLButtonElement>());
  const disponibles = pestanas.filter((p) => p.disponible);
  const indiceVisible = pestanas.findIndex((p) => p.seccion === visible);

  // Las flechas pasan de una pestaña a otra, como en cualquier lista de pestañas.
  function alTeclear(evento: KeyboardEvent<HTMLDivElement>) {
    const actual = disponibles.findIndex((p) => p.seccion === visible);
    const siguiente = {
      ArrowRight: actual + 1,
      ArrowLeft: actual - 1,
      Home: 0,
      End: disponibles.length - 1,
    }[evento.key];
    if (siguiente === undefined || disponibles.length === 0) return;
    evento.preventDefault();
    const destino = disponibles[(siguiente + disponibles.length) % disponibles.length]!;
    alElegir(destino.seccion);
    botones.current.get(destino.seccion)?.focus();
  }

  return (
    // La etiqueta y las pestañas quedan fijas arriba, sobre un fondo propio para que el contenido no se vea a través.
    <div
      // Sin desenfoque de fondo: en un celular sencillo hace que el desplazamiento se trabe.
      className="sticky top-0 z-20 -mx-3 space-y-1.5 px-3 pb-2 pt-2 sm:-mx-6 sm:px-6"
      style={{ background: 'color-mix(in srgb, var(--color-fondo, #fafaf9) 97%, transparent)' }}
    >
      <p id="titulo-pestanas" className="px-1 text-xs font-semibold uppercase tracking-[0.2em] text-stone-600">Cambiar algo</p>
      <div
        role="tablist"
        aria-labelledby="titulo-pestanas"
        onKeyDown={alTeclear}
        className="relative grid grid-cols-5 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/10"
      >
        {/* La pastilla oscura se desliza hasta la pestaña elegida: se ve de dónde viene y a dónde va. */}
        {indiceVisible >= 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-xl bg-stone-900 shadow transition-transform duration-300 ease-mover motion-reduce:transition-none"
            style={{ width: 'calc((100% - 1.5rem) / 5)', transform: `translateX(calc(${indiceVisible} * (100% + 0.25rem)))` }}
          />
        )}
        {pestanas.map((p) => {
          const elegida = p.seccion === visible;
          const circulo = p.estado === 'lista'
            ? 'bg-emerald-600 text-white'
            : p.estado === 'actual'
              ? (p.fallo ? 'bg-red-600 text-white' : elegida ? 'bg-white text-stone-900' : 'bg-stone-900 text-white')
              : p.numero === undefined
                ? (elegida ? 'bg-white text-stone-900' : 'bg-stone-200 text-stone-700')
                : 'bg-stone-200 text-stone-500';
          return (
            <button
              key={p.seccion}
              ref={(b) => {
                if (b) botones.current.set(p.seccion, b);
                else botones.current.delete(p.seccion);
              }}
              type="button"
              role="tab"
              id={idDePestana(p.seccion)}
              aria-controls={idDePanel(p.seccion)}
              aria-selected={elegida}
              tabIndex={elegida ? 0 : -1}
              disabled={!p.disponible}
              onClick={() => alElegir(p.seccion)}
              className={`relative flex min-h-[3.5rem] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[0.7rem] font-semibold leading-tight transition-colors sm:min-h-0 sm:flex-row sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm ${
                elegida ? 'text-white' : p.disponible ? 'text-stone-700 hover:bg-stone-100' : 'cursor-not-allowed text-stone-400'
              }`}
            >
              <span aria-hidden="true" className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] ${circulo}`}>
                {p.estado === 'lista' ? '✓' : p.numero ?? '$'}
              </span>
              <span className="max-w-full truncate">{p.nombre}</span>
              {(p.estado || p.teToca) && <span className="sr-only">{`${p.estado ? TEXTO_DE_ESTADO[p.estado] : ''}${p.teToca ? ', te toca a ti' : ''}`}</span>}
              {p.teToca && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
