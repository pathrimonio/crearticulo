import { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { describirErrores, TIPOS_DE_OFERTA, type TipoDeOferta } from './esquemas.ts';
import type { ClienteModelo } from './estratega.ts';
import { pedirJsonValido } from './respuesta.ts';

/**
 * HU06: el Taxónomo ordena lo que vende el negocio. Arma las secciones del
 * catálogo (con subcategorías si hacen falta), le da a cada producto o
 * servicio exactamente una categoría y entre 2 y 6 tags.
 */

export const TAGS_MINIMOS = 2;
export const TAGS_MAXIMOS = 6;
export const SECCIONES_MAXIMAS = 12;
export const SUBCATEGORIAS_MAXIMAS = 8;

export const EntradaTaxonomo = z.object({
  negocio: z.object({
    nombre: z.string(),
    frase: z.string(),
    rubro: z.string(),
    publico: z.string().optional(),
  }),
  tono_voz: z.string().optional(),
  productos: z
    .array(z.object({
      indice: z.number().int().nonnegative(),
      tipo: z.enum(TIPOS_DE_OFERTA).default('producto'),
      nombre: z.string(),
      precio: z.number().nullable().optional(),
      notas_dueno: z.string().optional(),
    }))
    .min(1)
    .max(50),
});
export type EntradaTaxonomo = z.infer<typeof EntradaTaxonomo>;

/** Normaliza un tag: minúsculas, sin espacios de sobra ni # adelante. */
export function normalizarTag(tag: string): string {
  return tag.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLocaleLowerCase('es');
}

const nombreCorto = (max: number) => z.string().trim().min(1, 'Falta el nombre').max(max);

const SeccionPropuesta = z.object({
  nombre: nombreCorto(40),
  subcategorias: z.array(nombreCorto(40)).max(SUBCATEGORIAS_MAXIMAS).default([]),
});

const AsignacionPropuesta = z.object({
  indice: z.number().int().nonnegative(),
  seccion: z.string().trim().min(1),
  subcategoria: z.string().trim().min(1).nullable().optional(),
  tags: z.array(z.string()).transform((tags) => [...new Set(tags.map(normalizarTag).filter((t) => t.length > 0))]),
});

const iguales = (a: string, b: string) => a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es');

/** Esquema de la respuesta, ya comparado con los productos que se mandaron. */
export function esquemaClasificacion(indices: number[]) {
  return z
    .object({
      secciones: z.array(SeccionPropuesta).min(1, 'Hace falta al menos una sección').max(SECCIONES_MAXIMAS),
      productos: z.array(AsignacionPropuesta),
    })
    .superRefine((datos, ctx) => {
      const nombres = datos.secciones.map((s) => s.nombre);
      nombres.forEach((nombre, i) => {
        if (nombres.findIndex((n) => iguales(n, nombre)) !== i) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['secciones', i], message: `La sección "${nombre}" está repetida` });
        }
      });
      const vistos = new Map<number, number>();
      datos.productos.forEach((asignacion, i) => {
        vistos.set(asignacion.indice, (vistos.get(asignacion.indice) ?? 0) + 1);
        if (!indices.includes(asignacion.indice)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productos', i], message: `No hay un producto con índice ${asignacion.indice}` });
        }
        const seccion = datos.secciones.find((s) => iguales(s.nombre, asignacion.seccion));
        if (!seccion) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productos', i], message: `El producto ${asignacion.indice} usa la sección "${asignacion.seccion}", que no está en la lista de secciones` });
        } else if (asignacion.subcategoria && !seccion.subcategorias.some((s) => iguales(s, asignacion.subcategoria!))) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productos', i], message: `El producto ${asignacion.indice} usa la subcategoría "${asignacion.subcategoria}", que no está dentro de "${seccion.nombre}"` });
        }
        if (asignacion.tags.length < TAGS_MINIMOS || asignacion.tags.length > TAGS_MAXIMOS) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productos', i], message: `El producto ${asignacion.indice} tiene ${asignacion.tags.length} tags distintos y debe tener entre ${TAGS_MINIMOS} y ${TAGS_MAXIMOS}` });
        }
      });
      for (const indice of indices) {
        const veces = vistos.get(indice) ?? 0;
        if (veces !== 1) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productos'], message: `El producto ${indice} aparece ${veces} veces y debe aparecer exactamente una` });
        }
      }
      datos.secciones.forEach((seccion, i) => {
        if (!datos.productos.some((p) => iguales(p.seccion, seccion.nombre))) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['secciones', i], message: `La sección "${seccion.nombre}" quedó vacía` });
        }
      });
    });
}
export type Clasificacion = z.infer<ReturnType<typeof esquemaClasificacion>>;

export const SISTEMA_TAXONOMO = `Eres el Taxónomo de Crearticulo. Ordenas lo que vende un pequeño negocio de Perú o Latinoamérica para armar su catálogo: secciones, subcategorías y tags. Un negocio puede vender productos, servicios o ambos.

Respondes solo con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "secciones": [{ "nombre": "<sección del catálogo>", "subcategorias": ["<subcategoría>"] }],
  "productos": [{ "indice": <número del producto>, "seccion": "<una de las secciones>", "subcategoria": "<una de sus subcategorías o null>", "tags": ["<tag>"] }]
}

Reglas:
- Entre 1 y ${SECCIONES_MAXIMAS} secciones, con nombres cortos que un cliente entienda (por ejemplo "Tortas", "Postres individuales", "Para eventos"). Ninguna sección queda vacía.
- Usa subcategorías solo si una sección tiene muchos productos que conviene separar; si no, deja "subcategorias" vacío y "subcategoria" en null.
- Cada producto o servicio aparece exactamente una vez en "productos", con su "indice" tal como viene, en una sola sección.
- Cada uno lleva entre ${TAGS_MINIMOS} y ${TAGS_MAXIMOS} tags en minúsculas, sin #, útiles para buscar y para redes (sabor, ocasión, tamaño, material, público). Reutiliza los mismos tags entre productos cuando corresponda.
- Si un elemento es un servicio, ubícalo en una sección de servicios o junto a lo que complementa, según lo que más ayude al cliente a encontrarlo.
- Escribe en español. No inventes productos ni cambies sus nombres.`;

export function mensajeTaxonomo(entrada: EntradaTaxonomo): string {
  const partes = [
    'Negocio:',
    JSON.stringify(entrada.negocio, null, 2),
  ];
  if (entrada.tono_voz) partes.push(`Tono de la marca aprobada: ${entrada.tono_voz}`);
  partes.push(
    `Lo que vende (${entrada.productos.length}):`,
    JSON.stringify(entrada.productos, null, 2),
    'Ordénalo en secciones y asigna los tags.',
  );
  return partes.join('\n\n');
}

export interface ProductoParaTaxonomo {
  tipo?: TipoDeOferta | null;
  nombre: string;
  precio?: number | null;
  notas_dueno?: string | null;
}

export function construirEntradaTaxonomo(
  negocio: { nombre: string; frase: string; rubro: string; publico?: string | null },
  productos: ProductoParaTaxonomo[],
  tonoVoz?: string | null,
): EntradaTaxonomo {
  return EntradaTaxonomo.parse({
    negocio: { nombre: negocio.nombre, frase: negocio.frase, rubro: negocio.rubro, publico: negocio.publico ?? undefined },
    tono_voz: tonoVoz ?? undefined,
    productos: productos.map((p, indice) => ({
      indice,
      tipo: p.tipo ?? 'producto',
      nombre: p.nombre,
      precio: p.precio ?? null,
      notas_dueno: p.notas_dueno ?? undefined,
    })),
  });
}

export async function clasificarCatalogo(entradaSinValidar: unknown, cliente: ClienteModelo) {
  const lectura = EntradaTaxonomo.safeParse(entradaSinValidar);
  if (!lectura.success) {
    throw new ErrorDeAgente('entrada_invalida', 'La entrada del Taxónomo no es válida', describirErrores(lectura.error));
  }
  const entrada = lectura.data;
  const { datos, llamadas } = await pedirJsonValido(
    cliente,
    { sistema: SISTEMA_TAXONOMO, mensaje: mensajeTaxonomo(entrada), maxTokens: 400 + entrada.productos.length * 80 },
    esquemaClasificacion(entrada.productos.map((p) => p.indice)),
    'El Taxónomo no devolvió una clasificación válida',
  );
  return { clasificacion: datos, llamadas };
}

/** Una sección o subcategoría ya lista para guardar, en orden. */
export interface CategoriaPlana {
  clave: string;
  nombre: string;
  orden: number;
  padre: string | null;
}

/**
 * Convierte la clasificación en filas para la tabla de categorías y en la
 * categoría de cada producto (la subcategoría si tiene, si no la sección).
 */
export function aplanarClasificacion(clasificacion: Clasificacion): {
  categorias: CategoriaPlana[];
  categoriaDe: Map<number, string>;
  tagsDe: Map<number, string[]>;
} {
  const categorias: CategoriaPlana[] = [];
  clasificacion.secciones.forEach((seccion, i) => {
    const clave = `s${i}`;
    categorias.push({ clave, nombre: seccion.nombre, orden: i, padre: null });
    seccion.subcategorias.forEach((sub, j) => categorias.push({ clave: `${clave}.${j}`, nombre: sub, orden: j, padre: clave }));
  });
  const categoriaDe = new Map<number, string>();
  const tagsDe = new Map<number, string[]>();
  for (const asignacion of clasificacion.productos) {
    const i = clasificacion.secciones.findIndex((s) => iguales(s.nombre, asignacion.seccion));
    const seccion = clasificacion.secciones[i]!;
    const j = asignacion.subcategoria ? seccion.subcategorias.findIndex((s) => iguales(s, asignacion.subcategoria!)) : -1;
    categoriaDe.set(asignacion.indice, j >= 0 ? `s${i}.${j}` : `s${i}`);
    tagsDe.set(asignacion.indice, asignacion.tags);
  }
  return { categorias, categoriaDe, tagsDe };
}
