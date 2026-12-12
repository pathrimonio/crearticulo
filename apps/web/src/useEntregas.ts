import { useEffect, useState } from 'react';
import { guardarEntregas, leerEntregas, type EleccionDeEntregas } from './preferencias.ts';

const EVENTO_ENTREGAS = 'crearticulo:entregas';

/**
 * FIA-9: lo que el dueño eligió recibir y el diseño de su catálogo. Las
 * descargas y la conversación con Catalia están en la misma página; al
 * cambiarlo en una, las demás se enteran.
 */
export function useEntregas(negocioId: string): [EleccionDeEntregas, (e: EleccionDeEntregas) => void] {
  const [eleccion, setEleccion] = useState<EleccionDeEntregas>(() => leerEntregas(negocioId));
  useEffect(() => {
    setEleccion(leerEntregas(negocioId));
    const alCambiar = () => setEleccion(leerEntregas(negocioId));
    window.addEventListener(EVENTO_ENTREGAS, alCambiar);
    return () => window.removeEventListener(EVENTO_ENTREGAS, alCambiar);
  }, [negocioId]);
  const cambiar = (nueva: EleccionDeEntregas) => {
    guardarEntregas(negocioId, nueva);
    setEleccion(leerEntregas(negocioId));
    window.dispatchEvent(new Event(EVENTO_ENTREGAS));
  };
  return [eleccion, cambiar];
}
