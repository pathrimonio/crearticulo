import { useEffect, useState } from 'react';
import {
  montoEnDolares,
  NIVELES,
  NIVELES_DE_DETALLE,
  PRECIOS_REVISADOS_EL,
  type DisponibilidadDeNiveles,
  type NivelDeDetalle,
} from '@crearticulo/agents';

/**
 * El nivel de detalle de la imagen que se va a generar: qué modelo de Gemini
 * la crea y cuánto cuesta. Se elige en el momento de generar, dentro del
 * mismo formulario. Las fichas no tienen nivel: siempre van con el mejor
 * modelo gratuito.
 */
export function ElegirNivel({ valor, alCambiar, disponibles, nombre = 'Nivel de detalle', deshabilitado = false }: {
  valor: NivelDeDetalle;
  alCambiar: (nivel: NivelDeDetalle) => void;
  disponibles?: DisponibilidadDeNiveles | null;
  nombre?: string;
  deshabilitado?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <p className="etiqueta" aria-hidden="true">{nombre}</p>
      <div role="radiogroup" aria-label={nombre} className="grid grid-cols-3 gap-1.5">
        {NIVELES_DE_DETALLE.map((nivel) => {
          const datos = NIVELES[nivel];
          const elegido = valor === nivel;
          const falta = disponibles ? !disponibles[nivel].escenas : false;
          return (
            <button
              key={nivel}
              type="button"
              role="radio"
              aria-checked={elegido}
              aria-label={datos.nombre}
              aria-describedby={`nivel-${nivel}-detalle`}
              title={`${datos.descripcion} Modelo ${datos.escenas.modelo}.`}
              disabled={deshabilitado}
              onClick={() => alCambiar(nivel)}
              className={`flex min-h-11 flex-col items-start justify-center rounded-lg px-2.5 py-1.5 text-left text-sm ring-1 transition-colors disabled:opacity-60 ${elegido ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-900 ring-stone-300 hover:ring-stone-500'}`}
            >
              <span className="font-semibold">{datos.nombre}</span>
              <span id={`nivel-${nivel}-detalle`} className={`text-xs ${elegido ? 'text-stone-200' : 'text-stone-500'}`}>
                {falta ? 'Tu clave no lo tiene' : montoEnDolares(datos.escenas.usdPorImagen)}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-stone-500">
        {NIVELES[valor].descripcion} Precio por imagen en dólares, revisado el {PRECIOS_REVISADOS_EL}; Google lo cobra a tu cuenta de facturación.
      </p>
    </div>
  );
}

/** Pregunta una vez qué modelos tiene la clave de Gemini. null mientras no se sabe o si no se pudo saber. */
export function useModelosDisponibles(pedir: () => Promise<DisponibilidadDeNiveles | null>) {
  const [disponibles, setDisponibles] = useState<DisponibilidadDeNiveles | null>(null);
  useEffect(() => {
    let activo = true;
    void pedir().then((d) => activo && setDisponibles(d)).catch(() => undefined);
    return () => {
      activo = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return disponibles;
}
