import type { ReactNode } from 'react';
import type { Presentacion } from '@crearticulo/agents';

/** Las esquinas de las tarjetas siguen las de la marca. */
export const ESQUINAS_DEL_MOSAICO: Record<Presentacion['esquinas'], string> = { rectas: 'rounded-md', suaves: 'rounded-2xl', redondas: 'rounded-3xl' };
const ESQUINAS_DE_LA_ETIQUETA: Record<Presentacion['esquinas'], string> = { rectas: 'rounded', suaves: 'rounded-xl', redondas: 'rounded-2xl' };

/**
 * Lo que se ve de un producto en el mosaico del catálogo: su foto de lado a
 * lado, la insignia arriba y el nombre con el precio sobre un vidrio
 * esmerilado con los colores de la marca. Lo usan el mosaico y el editor de
 * imágenes (Perfil), para que el dueño edite exactamente lo que ve en su catálogo.
 */
export function ContenidoDelMosaico({ nombre, precio, insignia, imagen, esquinas, porConfirmar = 0, conZoom = false }: {
  nombre: string;
  precio: string;
  insignia?: string | null;
  imagen: ReactNode;
  esquinas: Presentacion['esquinas'];
  porConfirmar?: number;
  /** En el mosaico, la foto se agranda un poco al pasar el puntero. */
  conZoom?: boolean;
}) {
  return (
    <>
      <span className={`absolute inset-0 ${conZoom ? 'transition-transform duration-500 group-hover:scale-[1.03]' : ''}`}>{imagen}</span>
      {porConfirmar > 0 && (
        <span className="absolute left-2 top-2 rounded-full bg-amber-300 px-2 py-0.5 text-[0.65rem] font-semibold text-amber-950 shadow-sm">
          Revisa {porConfirmar === 1 ? '1 dato' : `${porConfirmar} datos`}
        </span>
      )}
      {insignia && (
        <span className="absolute right-2 top-2 max-w-[70%] truncate rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide shadow-sm"
          style={{ background: 'var(--color-acento, var(--color-primario))', color: 'var(--color-sobre-acento, #fff)' }}>
          {insignia}
        </span>
      )}
      <span
        // El vidrio esmerilado (clase vidrio) se desenfoca solo en pantallas grandes: en el celular, muchas tarjetas con desenfoque traban el desplazamiento.
        className={`vidrio absolute inset-x-1.5 bottom-1.5 px-2 py-1.5 text-center shadow-sm ring-1 ring-white/40 sm:inset-x-2 sm:bottom-2 sm:px-3 sm:py-2 ${ESQUINAS_DE_LA_ETIQUETA[esquinas]}`}
        style={{ color: 'var(--color-texto)' }}
      >
        <span className="block truncate text-[0.8rem] font-semibold leading-snug sm:text-sm" style={{ fontFamily: 'var(--fuente-titulos)' }}>{nombre}</span>
        <span className="block truncate text-[0.7rem] leading-snug opacity-75 sm:text-xs">{precio}</span>
      </span>
    </>
  );
}
