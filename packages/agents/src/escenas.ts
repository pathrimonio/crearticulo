import { z } from 'zod';
import { NivelDeDetalle, TOPE_DE_ESCENAS } from './niveles.ts';

/**
 * Escenas con IA: el producto del dueño puesto en un ambiente de su marca y
 * su rubro, generado por un modelo de imagen de Gemini a partir de su foto.
 * El producto no se inventa ni se cambia: la foto es la referencia.
 */
export const IDEA_MAXIMA = 300;

export const PedidoDeEscena = z.object({
  negocio_id: z.string().uuid(),
  producto_id: z.string().uuid(),
  /** Lo que el dueño quiere ver, si lo escribe. */
  idea: z.string().trim().max(IDEA_MAXIMA, `La idea admite hasta ${IDEA_MAXIMA} caracteres`).optional(),
});
export type PedidoDeEscena = z.infer<typeof PedidoDeEscena>;

export const EscenaGuardada = z.object({
  id: z.string(),
  producto_id: z.string(),
  estado: z.enum(['generando', 'lista', 'fallida']),
  ruta: z.string().nullable(),
  idea: z.string().nullable(),
  nivel: NivelDeDetalle,
  modelo: z.string(),
  costo_usd: z.coerce.number(),
  error: z.string().nullable().optional(),
  created_at: z.string(),
});
export type EscenaGuardada = z.infer<typeof EscenaGuardada>;

/** Las escenas que todavía cuentan para el tope: las que no fallaron. */
export function escenasQueCuentan(escenas: Pick<EscenaGuardada, 'estado'>[]): number {
  return escenas.filter((e) => e.estado !== 'fallida').length;
}

export function quedanEscenas(escenas: Pick<EscenaGuardada, 'estado'>[]): number {
  return Math.max(0, TOPE_DE_ESCENAS - escenasQueCuentan(escenas));
}

/** Cada escena de un producto prueba un ambiente distinto, para que no salgan tres iguales. */
const AMBIENTES = [
  'sobre una superficie propia del rubro, como en el mostrador o la mesa de trabajo del negocio',
  'en uso o en el lugar donde lo disfruta un cliente, con un ambiente cálido y real',
  'en una composición de estudio con objetos del rubro que lo acompañan, sin quitarle protagonismo',
] as const;

export interface DatosDeEscena {
  negocio: { nombre: string; rubro: string };
  marca: { estilo: string; paleta: { rol: string; hex: string }[] };
  producto: { nombre: string; tipo: 'producto' | 'servicio' };
  idea?: string | null;
  /** Cuántas escenas tiene ya el producto: elige el ambiente. */
  anteriores: number;
}

/** Las instrucciones para el modelo de imagen. La foto del producto va como referencia junto a ellas. */
export function instruccionesDeEscena(datos: DatosDeEscena): string {
  const colores = datos.marca.paleta.map((c) => `${c.rol} ${c.hex}`).join(', ');
  const ambiente = AMBIENTES[datos.anteriores % AMBIENTES.length];
  const idea = datos.idea?.trim();
  return [
    `Crea una fotografía publicitaria cuadrada y realista de "${datos.producto.nombre}", de ${datos.negocio.nombre}, un negocio de ${datos.negocio.rubro}.`,
    `Usa la imagen adjunta como referencia exacta del ${datos.producto.tipo}: mantén su forma, colores, proporciones, etiquetas y detalles tal como son. No lo cambies, no lo dupliques y no inventes otro.`,
    `Ponlo ${ambiente}.`,
    idea ? `El dueño pide: ${idea}` : '',
    `El estilo de la marca es ${datos.marca.estilo}. Usa sus colores (${colores}) en el ambiente, la luz o los objetos de apoyo, de forma sutil.`,
    'Luz natural y suave, buena nitidez en el producto, fondo con algo de desenfoque. Sin texto, letras, precios, marcas de agua ni logos agregados. Sin personas con la cara visible.',
  ].filter(Boolean).join('\n');
}
