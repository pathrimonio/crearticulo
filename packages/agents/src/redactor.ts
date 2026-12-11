import { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { describirErrores, TIPOS_DE_OFERTA, type TipoDeOferta } from './esquemas.ts';
import type { ClienteModelo } from './estratega.ts';
import { pedirJsonValido } from './respuesta.ts';

/**
 * N1 (US-CRE-11): el Redactor escribe la ficha de cada producto o servicio en
 * el tono de la marca aprobada. Lo que no sale de los datos del dueño (medidas,
 * materiales, duración, ingredientes...) va en la lista de no confirmados para
 * que el dueño lo revise antes de publicar.
 */

export const CARACTERISTICAS_MINIMAS = 3;
/** Un producto de marca comercial puede llevar más datos técnicos del fabricante. */
export const CARACTERISTICAS_MAXIMAS = 8;
/** Lo que se pide para un producto o servicio propio del negocio. */
export const CARACTERISTICAS_SUGERIDAS = 5;

/** Lo que el Buscador encontró de un producto de marca, para que el Redactor lo use. */
export const InvestigacionParaRedactor = z.object({
  /** De dónde salió: la página de la marca o la que pegó el dueño. */
  fuente: z.object({ url: z.string(), dominio: z.string(), titulo: z.string().optional() }),
  nombre_oficial: z.string().optional(),
  caracteristicas: z.array(z.string()).max(12).default([]),
});
export type InvestigacionParaRedactor = z.infer<typeof InvestigacionParaRedactor>;

export const EntradaRedactor = z.object({
  negocio: z.object({ nombre: z.string(), rubro: z.string(), moneda: z.string(), publico: z.string().optional() }),
  marca: z.object({ tono_voz: z.string(), estilo: z.string() }),
  producto: z.object({
    tipo: z.enum(TIPOS_DE_OFERTA).default('producto'),
    nombre: z.string(),
    precio: z.number().nullable().optional(),
    notas_dueno: z.string().optional(),
    es_comercial: z.boolean().default(false),
    marca_modelo: z.string().optional(),
  }),
  seccion: z.string().optional(),
  tags: z.array(z.string()).default([]),
  /** Solo para productos de marca comercial, cuando el Buscador encontró algo. */
  investigacion: InvestigacionParaRedactor.optional(),
});
export type EntradaRedactor = z.infer<typeof EntradaRedactor>;

export const DatoNoConfirmado = z.object({
  dato: z.string().trim().min(1, 'Falta el dato').max(120),
  motivo: z.string().trim().min(1, 'Falta el motivo').max(200),
});
export type DatoNoConfirmado = z.infer<typeof DatoNoConfirmado>;

/** La ficha tal como queda guardada y como la edita el dueño. */
export const FichaContenido = z.object({
  nombre: z.string().trim().min(1, 'Falta el nombre').max(80, 'El nombre admite hasta 80 caracteres'),
  descripcion: z.string().trim().min(20, 'Escribe una descripción de al menos 20 caracteres').max(700, 'La descripción admite hasta 700 caracteres'),
  caracteristicas: z
    .array(z.string().trim().min(2, 'Una característica está vacía').max(140, 'Cada característica admite hasta 140 caracteres'))
    .min(CARACTERISTICAS_MINIMAS, `Escribe al menos ${CARACTERISTICAS_MINIMAS} características`)
    .max(CARACTERISTICAS_MAXIMAS, `Escribe hasta ${CARACTERISTICAS_MAXIMAS} características`),
  no_confirmados: z.array(DatoNoConfirmado).max(10).default([]),
});
export type FichaContenido = z.infer<typeof FichaContenido>;

export const SISTEMA_REDACTOR = `Eres el Redactor de fichas de Crearticulo. Escribes la ficha de catálogo de un producto o servicio de un pequeño negocio de Perú o Latinoamérica, en el tono de su marca.

Respondes solo con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "nombre": "<nombre comercial, claro y corto>",
  "descripcion": "<2 a 4 frases que invitan a comprar o reservar>",
  "caracteristicas": ["<dato concreto y útil>"],
  "no_confirmados": [{ "dato": "<lo que escribiste sin que el dueño lo dijera>", "motivo": "<por qué hay que confirmarlo>" }]
}

Reglas:
- Entre ${CARACTERISTICAS_MINIMAS} y ${CARACTERISTICAS_SUGERIDAS} características, cada una en una línea corta. Para un producto de marca comercial puedes llegar a ${CARACTERISTICAS_MAXIMAS}.
- El nombre puede pulir el que dio el dueño, pero sin cambiar qué es ni su tamaño o cantidad.
- No escribas el precio en la descripción ni en las características: el catálogo lo muestra aparte.
- Todo dato concreto que no venga en los datos del dueño (medidas, porciones, ingredientes, materiales, duración, tiempos de entrega, garantías) va también en "no_confirmados" con el motivo. Si no agregaste nada así, deja la lista vacía.
- No prometas nada que el negocio no dijo (envío gratis, descuentos, certificaciones).
- Si es un servicio, describe la experiencia y lo que incluye, no un objeto.
- Si el producto es de una marca comercial (es_comercial), elige las características que más le interesan a quien compra: medidas, capacidad, materiales, compatibilidad, potencia, duración de la batería, garantía del fabricante. Prefiere datos concretos a frases de venta.
- Si te paso datos de la página de la marca, úsalos y pon cada dato que tomes de ahí también en "no_confirmados" con el motivo "Lo encontramos en <dominio>; confirma que es tu modelo".
- Si es de marca comercial y no te paso datos de su página, puedes agregar datos técnicos que conozcas del modelo, cada uno en "no_confirmados" con el motivo "Dato general del modelo, sin fuente: confírmalo".
- Escribe en español neutro, en el tono de la marca.`;

export function mensajeRedactor(entrada: EntradaRedactor): string {
  return [
    'Negocio:',
    JSON.stringify(entrada.negocio, null, 2),
    `Marca aprobada. Tono: ${entrada.marca.tono_voz} Estilo: ${entrada.marca.estilo}`,
    `${entrada.producto.tipo === 'servicio' ? 'Servicio' : 'Producto'} (datos del dueño):`,
    JSON.stringify(entrada.producto, null, 2),
    entrada.seccion ? `Sección del catálogo: ${entrada.seccion}` : '',
    entrada.tags.length ? `Tags: ${entrada.tags.join(', ')}` : '',
    entrada.investigacion
      ? [
        `Datos de la página ${entrada.investigacion.fuente.dominio} (${entrada.investigacion.fuente.url}), sin confirmar por el dueño:`,
        entrada.investigacion.nombre_oficial ? `Nombre en esa página: ${entrada.investigacion.nombre_oficial}` : '',
        ...entrada.investigacion.caracteristicas.map((c) => `- ${c}`),
      ].filter(Boolean).join('\n')
      : '',
    'Escribe su ficha.',
  ].filter(Boolean).join('\n\n');
}

export function construirEntradaRedactor(datos: {
  negocio: { nombre: string; rubro: string; moneda: string; publico?: string | null };
  marca: { tono_voz: string; estilo: string };
  producto: {
    tipo?: TipoDeOferta | string | null;
    nombre: string;
    precio?: number | null;
    notas_dueno?: string | null;
    es_comercial?: boolean | null;
    marca_modelo?: string | null;
  };
  seccion?: string | null;
  tags?: string[];
  investigacion?: InvestigacionParaRedactor | null;
}): EntradaRedactor {
  return EntradaRedactor.parse({
    negocio: { ...datos.negocio, publico: datos.negocio.publico ?? undefined },
    marca: datos.marca,
    producto: {
      tipo: datos.producto.tipo === 'servicio' ? 'servicio' : 'producto',
      nombre: datos.producto.nombre,
      precio: datos.producto.precio ?? null,
      notas_dueno: datos.producto.notas_dueno ?? undefined,
      es_comercial: datos.producto.es_comercial === true,
      marca_modelo: datos.producto.marca_modelo ?? undefined,
    },
    seccion: datos.seccion ?? undefined,
    tags: datos.tags ?? [],
    // Lo encontrado en internet solo vale para un producto de marca comercial.
    investigacion: datos.producto.es_comercial === true && datos.investigacion && datos.investigacion.caracteristicas.length > 0
      ? datos.investigacion
      : undefined,
  });
}

export async function escribirFicha(entradaSinValidar: unknown, cliente: ClienteModelo) {
  const lectura = EntradaRedactor.safeParse(entradaSinValidar);
  if (!lectura.success) {
    throw new ErrorDeAgente('entrada_invalida', 'La entrada del Redactor no es válida', describirErrores(lectura.error));
  }
  const { datos, llamadas } = await pedirJsonValido(
    cliente,
    { sistema: SISTEMA_REDACTOR, mensaje: mensajeRedactor(lectura.data), maxTokens: 1200 },
    FichaContenido,
    'El Redactor no devolvió una ficha válida',
  );
  return { ficha: datos, llamadas };
}

/** Una ficha guardada (fila de la tabla fichas). */
export interface Ficha extends FichaContenido {
  id: string;
  producto_id: string;
  version: number;
  categoria_id: string | null;
  origen: 'agente' | 'manual';
  created_at: string;
}

/** De cada producto, solo la versión más nueva de su ficha. */
export function fichasVigentes<T extends { producto_id: string; version: number }>(fichas: T[]): T[] {
  const ultimas = new Map<string, T>();
  for (const ficha of fichas) {
    const actual = ultimas.get(ficha.producto_id);
    if (!actual || ficha.version > actual.version) ultimas.set(ficha.producto_id, ficha);
  }
  return [...ultimas.values()];
}

/**
 * N1: lo que el dueño todavía no confirmó. La exportación (iteración 4) lo usa
 * para avisar antes de publicar un dato no confirmado.
 */
export function datosPorConfirmar(fichas: Pick<Ficha, 'producto_id' | 'nombre' | 'no_confirmados'>[]) {
  return fichas
    .filter((f) => f.no_confirmados.length > 0)
    .map((f) => ({ producto_id: f.producto_id, nombre: f.nombre, datos: f.no_confirmados }));
}
