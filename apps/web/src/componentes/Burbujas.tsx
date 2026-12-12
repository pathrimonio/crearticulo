import type { ReactNode } from 'react';
import type { MensajeDeConversacion, Tarjeta } from '../conversacion.ts';
import { Girando } from './ui.tsx';

/** La inicial redonda de quien habla: la persona, el Jefe o un ayudante del equipo. */
function Avatar({ de, quien }: { de: MensajeDeConversacion['de']; quien?: string }) {
  if (de === 'persona') return null;
  const jefe = de === 'jefe';
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${jefe ? 'bg-stone-900 text-white' : 'bg-amber-100 text-amber-900'}`}
    >
      {jefe ? 'J' : (quien ?? 'E').replace(/^(Diseña|Ordena|Escribe|Prepara|Arma) tus? /i, '').charAt(0).toUpperCase()}
    </span>
  );
}

function TarjetaDelMensaje({ tarjeta, alIr }: { tarjeta: Tarjeta; alIr?: (destino: NonNullable<Tarjeta['destino']>) => void }) {
  return (
    <div className={`mt-2 overflow-hidden rounded-xl ring-1 ${tarjeta.tipo === 'resultado' ? 'bg-emerald-50 ring-emerald-200' : 'bg-white ring-black/10'}`}>
      <p className={`px-3 pt-2.5 text-sm font-semibold ${tarjeta.tipo === 'resultado' ? 'text-emerald-950' : 'text-stone-900'}`}>{tarjeta.titulo}</p>
      <ul className="space-y-0.5 px-3 pb-2.5 pt-1 text-sm text-stone-700">
        {tarjeta.filas.map((fila, i) => <li key={i} className="truncate">{fila}</li>)}
      </ul>
      {tarjeta.destino && tarjeta.boton && alIr && (
        <button
          type="button"
          onClick={() => alIr(tarjeta.destino!)}
          className="block w-full border-t border-black/5 bg-white/70 px-3 py-2 text-left text-sm font-semibold text-stone-900 transition hover:bg-white"
        >
          {tarjeta.boton} →
        </button>
      )}
    </div>
  );
}

/** Un mensaje de la conversación: a la derecha lo de la persona, a la izquierda lo del Jefe y su equipo. */
export function Burbuja({ m, alIr, fotos }: { m: MensajeDeConversacion; alIr?: (destino: NonNullable<Tarjeta['destino']>) => void; fotos?: ReactNode }) {
  const persona = m.de === 'persona';
  return (
    <li className={`flex animate-aparecer gap-2.5 ${persona ? 'justify-end' : ''}`}>
      <Avatar de={m.de} quien={m.quien} />
      <div className={`min-w-0 max-w-[85%] sm:max-w-[75%] ${persona ? 'text-right' : ''}`}>
        {!persona && <p className="mb-0.5 text-xs font-semibold text-stone-500">{m.de === 'jefe' ? 'Jefe de equipo' : m.quien}</p>}
        <div className={`inline-block whitespace-pre-line rounded-2xl px-3.5 py-2 text-left text-[0.95rem] leading-snug ${persona ? 'rounded-br-md bg-stone-900 text-white' : 'rounded-bl-md bg-white text-stone-800 shadow-sm ring-1 ring-black/5'}`}>
          {m.texto}
          {fotos}
          {!fotos && m.fotos ? <span className="mt-1 block text-xs opacity-75">{m.fotos} {m.fotos === 1 ? 'foto' : 'fotos'}</span> : null}
        </div>
        {m.tarjeta && <TarjetaDelMensaje tarjeta={m.tarjeta} alIr={alIr} />}
      </div>
    </li>
  );
}

/** El Jefe o su equipo están pensando. */
export function Escribiendo({ texto }: { texto: string }) {
  return (
    <li className="flex animate-aparecer gap-2.5" role="status">
      <Avatar de="jefe" />
      <p className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[0.95rem] text-stone-600 shadow-sm ring-1 ring-black/5">
        <Girando /> {texto}
      </p>
    </li>
  );
}
