import type { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { describirErrores } from './esquemas.ts';
import { extraerJson, type ClienteModelo, type ImagenParaModelo } from './estratega.ts';

export interface RespuestaValidada<T> {
  datos: T;
  /** Cuántas llamadas al modelo hicieron falta (1, o 2 si hubo que corregir). */
  llamadas: number;
}

/**
 * Pide al modelo un JSON y lo valida contra el esquema. Si no cumple, le pide
 * una corrección una sola vez, diciéndole qué falló. Si tampoco cumple, falla
 * y el coordinador decide si reintenta el paso. Es la misma regla del Estratega.
 */
export async function pedirJsonValido<T>(
  cliente: ClienteModelo,
  peticion: { sistema: string; mensaje: string; maxTokens: number; imagenes?: ImagenParaModelo[] },
  esquema: z.ZodType<T, z.ZodTypeDef, unknown>,
  queFallo: string,
): Promise<RespuestaValidada<T>> {
  let ultimoError: string[] = [];
  for (let llamada = 1; llamada <= 2; llamada += 1) {
    const texto = await cliente.completar({
      sistema: peticion.sistema,
      mensaje: llamada === 1
        ? peticion.mensaje
        : `${peticion.mensaje}\n\nTu respuesta anterior no cumplió estas reglas:\n- ${ultimoError.join('\n- ')}\nResponde de nuevo solo con el JSON corregido.`,
      maxTokens: peticion.maxTokens,
      ...(peticion.imagenes ? { imagenes: peticion.imagenes } : {}),
    });
    let datos: unknown;
    try {
      datos = extraerJson(texto);
    } catch (error) {
      ultimoError = [(error as Error).message];
      continue;
    }
    const resultado = esquema.safeParse(datos);
    if (resultado.success) return { datos: resultado.data, llamadas: llamada };
    ultimoError = describirErrores(resultado.error);
  }
  throw new ErrorDeAgente('respuesta_invalida', queFallo, ultimoError);
}
