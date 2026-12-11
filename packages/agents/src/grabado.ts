import type { ClienteModelo } from './estratega.ts';

/**
 * Cliente que contesta con respuestas grabadas, en orden. Sirve para las
 * pruebas y para el modo demo: no llama al modelo ni gasta dinero.
 */
export function clienteGrabado(respuestas: string[]): ClienteModelo & { peticiones: { sistema: string; mensaje: string }[] } {
  const peticiones: { sistema: string; mensaje: string }[] = [];
  let siguiente = 0;
  return {
    peticiones,
    async completar(peticion) {
      peticiones.push({ sistema: peticion.sistema, mensaje: peticion.mensaje });
      const respuesta = respuestas[Math.min(siguiente, respuestas.length - 1)];
      siguiente += 1;
      if (respuesta === undefined) throw new Error('No hay respuestas grabadas');
      return respuesta;
    },
  };
}
