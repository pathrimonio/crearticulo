import { useState, type ReactNode } from 'react';
import { NOMBRES_DE_FUENTE } from '@crearticulo/agents';
import type { FotoDeGaleria } from '../servicio/tipos.ts';

/**
 * La imagen de la ficha con las otras fotos del producto: abajo, una tira de
 * miniaturas para pasar de la principal (la del mosaico y el PDF) a las demás.
 * Sin galería, muestra solo la principal, como siempre.
 */
export function ImagenConGaleria({ nombre, principal, principalUrl, galeria }: {
  nombre: string;
  /** La imagen principal tal como la dibuja la ficha (con su fondo de marca, escena o recorte). */
  principal: ReactNode;
  /** La foto principal, para su miniatura. */
  principalUrl: string | null;
  galeria?: FotoDeGaleria[];
}) {
  const [vista, setVista] = useState(0);
  const otras = galeria ?? [];
  if (otras.length === 0) return <>{principal}</>;
  const actual = vista > 0 ? otras[vista - 1] : null;
  const credito = actual && [actual.fuente ? NOMBRES_DE_FUENTE[actual.fuente] : actual.dominio, actual.licencia, actual.autor].filter(Boolean).join(' · ');

  return (
    <>
      {actual ? (
        <img src={actual.url} alt={`Foto ${vista + 1} de ${nombre}`} className="absolute inset-0 h-full w-full object-cover" />
      ) : principal}
      {credito && (
        <p className="absolute left-2 top-2 max-w-[80%] truncate rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">{credito}</p>
      )}
      <div role="group" aria-label={`Fotos de ${nombre}`} className="absolute inset-x-2 bottom-2 flex gap-1.5">
        {[principalUrl, ...otras.map((f) => f.url)].map((url, i) => (
          <button
            key={`${i}-${url ?? 'principal'}`}
            type="button"
            aria-pressed={vista === i}
            aria-label={i === 0 ? `Ver la foto principal de ${nombre}` : `Ver la foto ${i + 1} de ${nombre}`}
            onClick={(e) => { e.stopPropagation(); setVista(i); }}
            className={`h-11 w-11 shrink-0 overflow-hidden rounded-md bg-white/80 shadow-sm ring-2 transition sm:h-12 sm:w-12 ${vista === i ? 'ring-white' : 'ring-black/10 opacity-80 hover:opacity-100'}`}
          >
            {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span aria-hidden="true" className="text-xs font-semibold">1</span>}
          </button>
        ))}
      </div>
    </>
  );
}
