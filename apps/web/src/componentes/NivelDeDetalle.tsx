import { useEffect, useState } from 'react';
import {
  costoPorProducto,
  montoEnDolares,
  NIVELES,
  NIVELES_DE_DETALLE,
  PRECIOS_REVISADOS_EL,
  TOPE_DE_ESCENAS,
  type DisponibilidadDeNiveles,
  type NivelDeDetalle,
} from '@crearticulo/agents';
import { Insignia } from './ui.tsx';

/**
 * El nivel de detalle: qué modelo de Gemini escribe las fichas y cuál genera
 * las escenas. Las fichas van con la clave gratuita y las escenas con la de
 * pago. Muestra lo que cuesta cada nivel por producto, para elegir con el
 * número a la vista, y avisa si una clave de Gemini no tiene un modelo.
 */
export function ElegirNivel({ valor, alCambiar, disponibles, nombre = 'Nivel de detalle', deshabilitado = false }: {
  valor: NivelDeDetalle;
  alCambiar: (nivel: NivelDeDetalle) => void;
  disponibles?: DisponibilidadDeNiveles | null;
  nombre?: string;
  deshabilitado?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label={nombre} className="grid gap-2 md:grid-cols-3">
        {NIVELES_DE_DETALLE.map((nivel) => {
          const datos = NIVELES[nivel];
          const costo = costoPorProducto(nivel);
          const elegido = valor === nivel;
          const falta = disponibles ? [
            ...(disponibles[nivel].fichas ? [] : ['fichas']),
            ...(disponibles[nivel].escenas ? [] : ['escenas']),
          ] : [];
          return (
            <button
              key={nivel}
              type="button"
              role="radio"
              aria-checked={elegido}
              aria-label={datos.nombre}
              aria-describedby={`nivel-${nivel}-detalle`}
              disabled={deshabilitado}
              onClick={() => alCambiar(nivel)}
              className={`flex flex-col gap-1.5 rounded-xl p-3 text-left text-sm ring-1 transition-colors disabled:opacity-60 ${elegido ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-900 ring-stone-300 hover:ring-stone-500'}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold">{datos.nombre}</span>
                {falta.length > 0 && <Insignia tono="atencion">Sin {falta.join(' ni ')} con tu clave</Insignia>}
              </span>
              <span id={`nivel-${nivel}-detalle`} className={elegido ? 'text-stone-200' : 'text-stone-600'}>{datos.descripcion}</span>
              <span className="font-semibold">Ficha: {datos.fichas.gratis ? 'gratis' : montoEnDolares(costo.ficha)}</span>
              <span className="font-semibold">Cada escena: {montoEnDolares(costo.escena)}</span>
              <span className={`text-xs ${elegido ? 'text-stone-300' : 'text-stone-500'}`}>
                Con {TOPE_DE_ESCENAS} escenas, unos {montoEnDolares(costo.total)} por producto
              </span>
              <span className={`text-xs ${elegido ? 'text-stone-300' : 'text-stone-500'}`}>
                {datos.fichas.modelo} · {datos.escenas.modelo}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-stone-500">
        Las fichas y los demás textos usan tu clave gratuita de Gemini; solo las escenas usan la de pago. Precios en dólares, revisados el {PRECIOS_REVISADOS_EL}; Google cobra las escenas a tu cuenta de facturación.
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
