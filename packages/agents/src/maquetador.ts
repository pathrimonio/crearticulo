import { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { describirErrores, TIPOS_DE_OFERTA } from './esquemas.ts';
import type { ClienteModelo } from './estratega.ts';
import { pedirJsonValido } from './respuesta.ts';
import { normalizarTag } from './taxonomo.ts';

/**
 * HU10: el Maquetador cierra el catálogo. Escribe el pie de publicación de
 * cada producto o servicio y de cada página del catálogo (la portada y una por
 * sección), en el tono de la marca, listos para copiar en redes.
 *
 * El PDF, los JPG y la hoja de cálculo se arman con las plantillas a partir de
 * lo que ya aprobó el dueño (marca, fichas, imágenes): no los inventa el modelo.
 *
 * Si el modelo no responde bien, los pies se arman con una plantilla a partir
 * de las fichas, así la exportación nunca se queda trabada.
 */

export const PIE_MINIMO = 20;
export const PIE_MAXIMO = 600;
export const HASHTAGS_MAXIMOS = 5;

export const EntradaMaquetador = z.object({
  negocio: z.object({
    nombre: z.string(),
    rubro: z.string(),
    frase: z.string(),
    moneda: z.string().regex(/^[A-Z]{3}$/).default('PEN'),
    /** Instagram, WhatsApp... para cerrar el pie con cómo pedir. */
    contacto: z.string().optional(),
  }),
  marca: z.object({ tono_voz: z.string() }),
  secciones: z.array(z.object({
    id: z.string(),
    nombre: z.string(),
    productos: z.array(z.object({
      id: z.string(),
      tipo: z.enum(TIPOS_DE_OFERTA).default('producto'),
      nombre: z.string(),
      precio: z.number().nonnegative().nullable(),
      descripcion: z.string(),
      tags: z.array(z.string()).default([]),
    })),
  })).min(1, 'El catálogo no tiene secciones'),
});
export type EntradaMaquetador = z.infer<typeof EntradaMaquetador>;

const Pie = z.string().trim()
  .min(PIE_MINIMO, `Cada pie necesita al menos ${PIE_MINIMO} caracteres`)
  .max(PIE_MAXIMO, `Cada pie admite hasta ${PIE_MAXIMO} caracteres`);

/** Lo que devuelve el modelo: los productos y las secciones van por su número de orden. */
export const RespuestaMaquetador = z.object({
  portada: Pie,
  secciones: z.array(z.object({ indice: z.number().int().min(0), pie: Pie })),
  productos: z.array(z.object({ indice: z.number().int().min(0), pie: Pie })),
});
export type RespuestaMaquetador = z.infer<typeof RespuestaMaquetador>;

/**
 * Los pies ya ubicados por id: así quedan en la salida del paso y así los usa
 * la web. portada: el pie de la portada; secciones: categoria_id → pie de esa
 * página; productos: producto_id → pie del producto o servicio; origen: agente
 * si los escribió el modelo, respaldo si salieron de la plantilla.
 */
export const PiesDePublicacion = z.object({
  portada: z.string(),
  secciones: z.record(z.string()),
  productos: z.record(z.string()),
  origen: z.enum(['agente', 'respaldo']),
});
export type PiesDePublicacion = z.infer<typeof PiesDePublicacion>;

/** Los pies del último paso listo del Maquetador, si los hay y tienen la forma esperada. */
export function piesDelPaso(salida: unknown): PiesDePublicacion | null {
  const lectura = PiesDePublicacion.safeParse((salida as { pies?: unknown } | null)?.pies);
  return lectura.success ? lectura.data : null;
}

// ---------------------------------------------------------------------------
// El orden del catálogo: lo comparten el Maquetador, el PDF y la pantalla
// ---------------------------------------------------------------------------

export const SIN_SECCION = 'sin-seccion';

export interface CategoriaDeCatalogo {
  id: string;
  nombre: string;
  orden: number;
  padre_id: string | null;
}

export interface SeccionDeCatalogo<F> {
  /** El id de la sección, o SIN_SECCION para lo que no tiene. */
  id: string;
  nombre: string;
  /** Primero los de la sección y luego los de cada subcategoría, en orden. */
  fichas: F[];
}

/**
 * Las secciones del catálogo en orden, cada una con las fichas de sus
 * subcategorías. Lo que no tiene sección va al final, en "Otros". Las
 * secciones vacías no se muestran. Dentro de cada grupo, las fichas siguen el
 * orden en que el dueño cargó los productos.
 */
export function armarSecciones<F extends { producto_id: string; categoria_id: string | null }>(
  categorias: CategoriaDeCatalogo[],
  fichas: F[],
  ordenDeProductos: string[],
): SeccionDeCatalogo<F>[] {
  const porOrden = (a: CategoriaDeCatalogo, b: CategoriaDeCatalogo) => a.orden - b.orden;
  const posicion = (id: string) => {
    const i = ordenDeProductos.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const enOrden = (lista: F[]) => [...lista].sort((a, b) => posicion(a.producto_id) - posicion(b.producto_id));
  const visibles = fichas.filter((f) => ordenDeProductos.includes(f.producto_id));
  const usadas = new Set<string>();
  const secciones: SeccionDeCatalogo<F>[] = [];
  for (const seccion of categorias.filter((c) => !c.padre_id).sort(porOrden)) {
    const grupos = [seccion, ...categorias.filter((c) => c.padre_id === seccion.id).sort(porOrden)];
    const propias = grupos.flatMap((g) => enOrden(visibles.filter((f) => f.categoria_id === g.id)));
    propias.forEach((f) => usadas.add(f.producto_id));
    if (propias.length > 0) secciones.push({ id: seccion.id, nombre: seccion.nombre, fichas: propias });
  }
  const resto = enOrden(visibles.filter((f) => !usadas.has(f.producto_id)));
  if (resto.length > 0) secciones.push({ id: SIN_SECCION, nombre: 'Otros', fichas: resto });
  return secciones;
}

export const PRECIO_A_CONSULTAR = 'Consultar precio';

/** El precio como se muestra en el catálogo: "S/ 45.00" o "Consultar precio". */
export function textoDePrecio(precio: number | null | undefined, moneda = 'PEN'): string {
  if (precio === null || precio === undefined || Number.isNaN(precio)) return PRECIO_A_CONSULTAR;
  try {
    return new Intl.NumberFormat('es-PE', { style: 'currency', currency: moneda }).format(precio);
  } catch {
    return `${moneda} ${precio.toFixed(2)}`;
  }
}

/** Cómo pedir, a partir de las redes que dio el dueño. */
export function contactoDe(redes: Record<string, string | undefined> | null | undefined): string | undefined {
  if (!redes) return undefined;
  const partes = [
    redes.whatsapp ? `WhatsApp ${redes.whatsapp}` : '',
    redes.instagram ? `Instagram ${redes.instagram.startsWith('@') ? redes.instagram : `@${redes.instagram}`}` : '',
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(' o ') : undefined;
}

/** Arma la entrada con el catálogo en el mismo orden que el PDF. */
export function construirEntradaMaquetador(datos: {
  negocio: { nombre: string; rubro: string; frase: string; moneda?: string; redes_sociales?: Record<string, string | undefined> | null };
  marca: { tono_voz: string };
  categorias: CategoriaDeCatalogo[];
  fichas: { producto_id: string; categoria_id: string | null; nombre: string; descripcion: string }[];
  productos: { id: string; tipo?: string | null; precio: number | null }[];
  tags: Record<string, string[]>;
}): EntradaMaquetador {
  const productoDe = new Map(datos.productos.map((p) => [p.id, p]));
  const secciones = armarSecciones(datos.categorias, datos.fichas, datos.productos.map((p) => p.id));
  return EntradaMaquetador.parse({
    negocio: {
      nombre: datos.negocio.nombre,
      rubro: datos.negocio.rubro,
      frase: datos.negocio.frase,
      moneda: datos.negocio.moneda ?? 'PEN',
      contacto: contactoDe(datos.negocio.redes_sociales),
    },
    marca: { tono_voz: datos.marca.tono_voz },
    secciones: secciones.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      productos: s.fichas.map((f) => {
        const producto = productoDe.get(f.producto_id);
        return {
          id: f.producto_id,
          tipo: producto?.tipo === 'servicio' ? 'servicio' : 'producto',
          nombre: f.nombre,
          precio: producto?.precio ?? null,
          descripcion: f.descripcion,
          tags: datos.tags[f.producto_id] ?? [],
        };
      }),
    })),
  });
}

export function productosEnOrden(entrada: EntradaMaquetador) {
  return entrada.secciones.flatMap((s) => s.productos);
}

export const SISTEMA_MAQUETADOR = `Eres el Maquetador de Crearticulo. El catálogo de un pequeño negocio ya está aprobado por su dueño: marca, secciones, fichas e imágenes. Tu trabajo es escribir los pies de publicación para redes sociales: uno para la portada del catálogo, uno por cada sección y uno por cada producto o servicio.

Respondes solo con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "portada": "<pie para anunciar el catálogo completo>",
  "secciones": [{ "indice": <número de la sección>, "pie": "<pie de esa página>" }],
  "productos": [{ "indice": <número del producto>, "pie": "<pie de ese producto>" }]
}

Reglas:
- Un pie por cada sección y por cada producto de la lista, con el mismo número que te paso. Ni más ni menos.
- Cada pie tiene entre ${PIE_MINIMO} y ${PIE_MAXIMO} caracteres, en el tono de la marca, en español neutro.
- Usa solo lo que dicen las fichas: no inventes ingredientes, medidas, promociones, descuentos ni fechas.
- Si el precio dice "${PRECIO_A_CONSULTAR}", invita a escribir para cotizar; si tiene precio, puedes mencionarlo tal cual.
- Termina cada pie con hasta ${HASHTAGS_MAXIMOS} hashtags tomados de los tags, sin tildes ni espacios.
- Si te paso cómo contactar al negocio, cierra el pie de la portada con eso.`;

export function mensajeMaquetador(entrada: EntradaMaquetador): string {
  let numero = 0;
  const secciones = entrada.secciones.map((seccion, indice) => {
    const productos = seccion.productos.map((p) => {
      const linea = `  Producto ${numero}: ${p.nombre} (${p.tipo}) · ${textoDePrecio(p.precio, entrada.negocio.moneda)} · tags: ${p.tags.join(', ') || 'sin tags'}\n    ${p.descripcion}`;
      numero += 1;
      return linea;
    });
    return [`Sección ${indice}: ${seccion.nombre}`, ...productos].join('\n');
  });
  return [
    `Negocio: ${entrada.negocio.nombre} (${entrada.negocio.rubro}). ${entrada.negocio.frase}`,
    entrada.negocio.contacto ? `Cómo contactar: ${entrada.negocio.contacto}` : '',
    `Tono de la marca: ${entrada.marca.tono_voz}`,
    secciones.join('\n\n'),
  ].filter(Boolean).join('\n\n');
}

/** Hashtag sin tildes, espacios ni signos: #tortasdechocolate. */
export function hashtag(tag: string): string {
  const limpio = normalizarTag(tag).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]/g, '');
  return limpio ? `#${limpio}` : '';
}

function recortar(texto: string, maximo: number): string {
  if (texto.length <= maximo) return texto;
  return `${texto.slice(0, maximo - 1).replace(/\s+\S*$/, '')}…`;
}

/** Pies armados con una plantilla, a partir de las fichas. Siempre son válidos. */
export function piesDeRespaldo(entradaSinValidar: EntradaMaquetador): PiesDePublicacion {
  const entrada = EntradaMaquetador.parse(entradaSinValidar);
  const etiquetas = (tags: string[]) => [...new Set(tags.map(hashtag).filter(Boolean))].slice(0, HASHTAGS_MAXIMOS).join(' ');
  const pie = (cuerpo: string, tags: string[]) => {
    const final = etiquetas(tags);
    return recortar(cuerpo, PIE_MAXIMO - final.length - 2) + (final ? `\n\n${final}` : '');
  };
  const rubro = [entrada.negocio.rubro];
  const productos: Record<string, string> = {};
  const secciones: Record<string, string> = {};
  for (const seccion of entrada.secciones) {
    const nombres = seccion.productos.map((p) => p.nombre);
    secciones[seccion.id] = pie(
      `${seccion.nombre} en ${entrada.negocio.nombre}: ${nombres.length > 0 ? nombres.join(', ') : 'muy pronto'}. Escríbenos para pedir el tuyo.`,
      [...rubro, seccion.nombre],
    );
    for (const p of seccion.productos) {
      const precio = p.precio === null ? 'Escríbenos para cotizar.' : `${textoDePrecio(p.precio, entrada.negocio.moneda)}.`;
      productos[p.id] = pie(`${p.nombre}. ${p.descripcion} ${precio}`, [...p.tags, ...rubro]);
    }
  }
  const contacto = entrada.negocio.contacto ? ` Pide por ${entrada.negocio.contacto}.` : '';
  return {
    portada: pie(`Ya está nuestro catálogo: ${entrada.negocio.frase}.${contacto}`, [...rubro, entrada.negocio.nombre]),
    secciones,
    productos,
    origen: 'respaldo',
  };
}

export interface ResultadoMaquetador {
  pies: PiesDePublicacion;
  llamadas: number;
  error?: string;
}

/** Escribe los pies con el modelo y, si no lo logra, usa la plantilla. */
export async function escribirPies(entradaSinValidar: unknown, cliente: ClienteModelo): Promise<ResultadoMaquetador> {
  const lectura = EntradaMaquetador.safeParse(entradaSinValidar);
  if (!lectura.success) {
    throw new ErrorDeAgente('entrada_invalida', 'La entrada del Maquetador no es válida', describirErrores(lectura.error));
  }
  const entrada = lectura.data;
  const productos = productosEnOrden(entrada);
  const esquema = RespuestaMaquetador.superRefine((r, ctx) => {
    const revisar = (lista: { indice: number }[], total: number, que: 'secciones' | 'productos') => {
      const indices = lista.map((x) => x.indice).sort((a, b) => a - b);
      const esperados = Array.from({ length: total }, (_, i) => i);
      if (indices.length !== total || indices.some((n, i) => n !== esperados[i])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [que],
          message: `Se espera un pie por cada uno de los ${total} ${que}, numerados de 0 a ${total - 1}, sin repetir`,
        });
      }
    };
    revisar(r.secciones, entrada.secciones.length, 'secciones');
    revisar(r.productos, productos.length, 'productos');
  });

  let llamadas = 0;
  const contado: ClienteModelo = {
    completar: (peticion) => {
      llamadas += 1;
      return cliente.completar(peticion);
    },
  };
  try {
    const { datos } = await pedirJsonValido(
      contado,
      { sistema: SISTEMA_MAQUETADOR, mensaje: mensajeMaquetador(entrada), maxTokens: 400 + 180 * (productos.length + entrada.secciones.length) },
      esquema,
      'El Maquetador no devolvió pies válidos',
    );
    return {
      pies: {
        portada: datos.portada,
        secciones: Object.fromEntries(datos.secciones.map((s) => [entrada.secciones[s.indice]!.id, s.pie])),
        productos: Object.fromEntries(datos.productos.map((p) => [productos[p.indice]!.id, p.pie])),
        origen: 'agente',
      },
      llamadas,
    };
  } catch (error) {
    return { pies: piesDeRespaldo(entrada), llamadas, error: (error as Error).message };
  }
}
