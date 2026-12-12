import { z } from 'zod';
import { AltaNegocio, colorHex, DESCRIPCION_MAXIMA, PRODUCTOS_MAXIMOS, type ProductoEntrada } from './esquemas.ts';
import { extraerJson, type ClienteModelo, type ImagenParaModelo } from './estratega.ts';

/**
 * El Jefe de equipo. La persona le da una sola instrucción ("Tengo una
 * pastelería, Dulce Nube, vendo torta de chocolate a 45 y alfajores a 2.50") y
 * sus fotos; el Jefe entiende el negocio y lo que vende, y se lo pasa al
 * Estratega para que el equipo arme todo solo. Después, cada pedido en
 * palabras ("sube los alfajores a 3", "agrega brownie a 6") lo convierte en
 * acciones para el agente que toca.
 *
 * Entiende con Gemini (clave gratuita). Si el modelo falla, o en el modo demo,
 * entiende con reglas propias: el camino principal nunca se queda sin Jefe.
 */

// ---------------------------------------------------------------------------
// La instrucción inicial
// ---------------------------------------------------------------------------

export const ProductoDelEncargo = z.object({
  nombre: z.string().trim().min(1).max(80),
  precio: z.number().nonnegative().nullable().default(null),
  tipo: z.enum(['producto', 'servicio']).default('producto'),
  /** Lo que la persona dijo del producto: ayuda al Redactor. */
  notas: z.string().trim().max(DESCRIPCION_MAXIMA).optional(),
  /** El número de la foto que muestra este producto (empieza en 0), si hay una. */
  foto: z.number().int().nonnegative().nullable().optional(),
});
export type ProductoDelEncargo = z.infer<typeof ProductoDelEncargo>;

export const EncargoEntendido = z.object({
  negocio: z.object({
    nombre: z.string().trim().min(1).max(80),
    frase: z.string().trim().min(1).max(160),
    rubro: z.string().trim().min(1).max(60),
    publico: z.string().trim().max(200).optional(),
    moneda: z.string().regex(/^[A-Z]{3}$/).default('PEN'),
    whatsapp: z.string().trim().max(30).optional(),
    instagram: z.string().trim().max(100).optional(),
    direccion: z.string().trim().max(160).optional(),
    /** Colores que la persona pidió, en #RRGGBB. */
    colores: z.array(colorHex).max(6).default([]),
    /** Gustos de marca que dijo (estilo, ambiente). */
    notas_marca: z.string().trim().max(400).optional(),
  }),
  productos: z.array(ProductoDelEncargo).min(1).max(PRODUCTOS_MAXIMOS),
  /** Una o dos frases para la persona: qué entendió y qué hace ahora el equipo. */
  resumen: z.string().trim().min(1).max(400),
});
export type EncargoEntendido = z.infer<typeof EncargoEntendido>;

/** Lo que el navegador le manda al Jefe con la instrucción inicial. */
export const PedidoDeEncargo = z.object({
  modo: z.literal('encargo'),
  texto: z.string().trim().min(3).max(3000),
  /** Los nombres de archivo de las fotos, en orden. */
  fotos: z.array(z.string().max(200)).max(PRODUCTOS_MAXIMOS).default([]),
  /** Las fotos achicadas (JPG en base64), en el mismo orden, para que el Jefe las mire. Hasta 8. */
  miniaturas: z.array(z.object({ mime: z.literal('image/jpeg'), base64: z.string().max(400_000) })).max(8).default([]),
});
export type PedidoDeEncargo = z.infer<typeof PedidoDeEncargo>;

export const INSTRUCCIONES_DEL_ENCARGO = `Eres Catalia, quien coordina al equipo de agentes de Crearticulo, una app que arma el catálogo, la marca y las imágenes para redes de un pequeño negocio de Perú o Latinoamérica. La persona no sabe de tecnología y te dio UNA instrucción, a veces con fotos de lo que vende. Entiende su negocio y lo que vende para pasárselo a tu equipo de agentes.

Reglas:
- negocio.nombre: el nombre del negocio si lo dice. Si no lo dice, inventa uno corto y cálido según el rubro (por ejemplo "Dulce Nube" para una pastelería).
- negocio.frase: una frase corta que diga qué ofrece, en palabras de la persona (máximo 120 caracteres).
- negocio.rubro: una o dos palabras (pastelería, ropa de bebé, barbería…).
- negocio.moneda: PEN salvo que diga dólares (USD), pesos mexicanos (MXN), pesos colombianos (COP) u otra.
- whatsapp, instagram, direccion: solo si los dice.
- colores: solo si nombra colores; conviértelos a #RRGGBB. notas_marca: el estilo o ambiente que pide, si lo pide.
- productos: cada producto o servicio que nombra, con su precio como número (sin moneda) o null si no lo dice. tipo "servicio" si es un servicio (un corte, una clase, una sesión).
- Si hay fotos, mira cada una: si muestra un producto que la persona nombró, pon en ese producto "foto" con el número de la foto (la primera es 0). Si una foto muestra un producto que no nombró, agrégalo con un nombre corto y claro de lo que se ve, precio null y su número de foto. Usa también el nombre del archivo si dice qué es.
- notas: lo que la persona dijo de ese producto (sabor, tamaño, material), si lo dijo. No inventes datos.
- resumen: una o dos frases en español, de tú, cálidas y concretas: qué entendiste (nombre, rubro, cuántos productos) y que ahora tu equipo arma la marca, las fichas, las imágenes y el catálogo.

Responde solo con un objeto JSON con las claves negocio y productos y resumen. Ejemplo:
{"negocio":{"nombre":"Dulce Nube","frase":"Tortas y postres caseros en Arequipa","rubro":"pastelería","moneda":"PEN","colores":["#F4A7B9"],"notas_marca":"tierno y artesanal"},"productos":[{"nombre":"Torta de chocolate","precio":45,"tipo":"producto","foto":0},{"nombre":"Alfajores","precio":2.5,"tipo":"producto","foto":null}],"resumen":"Entendí que Dulce Nube es una pastelería con 2 productos. Ya le pasé todo a tu equipo: ahora arma tu marca, tus fichas, tus imágenes y tu catálogo."}`;

export function mensajeDelEncargo(pedido: Pick<PedidoDeEncargo, 'texto' | 'fotos'>): string {
  const fotos = pedido.fotos.length > 0
    ? `\n\nFotos (en orden):\n${pedido.fotos.map((f, i) => `${i}: ${f}`).join('\n')}`
    : '\n\nNo subió fotos.';
  return `Instrucción de la persona:\n"""${pedido.texto}"""${fotos}`;
}

/** El Jefe entiende la instrucción con el modelo. Lanza si la respuesta no sirve. */
export async function entenderEncargo(modelo: ClienteModelo, pedido: PedidoDeEncargo): Promise<EncargoEntendido> {
  const imagenes: ImagenParaModelo[] = pedido.miniaturas.map((m) => ({ mime: m.mime, base64: m.base64 }) as ImagenParaModelo);
  const texto = await modelo.completar({
    sistema: INSTRUCCIONES_DEL_ENCARGO,
    mensaje: mensajeDelEncargo(pedido),
    maxTokens: 4000,
    ...(imagenes.length > 0 ? { imagenes } : {}),
  });
  const encargo = EncargoEntendido.parse(extraerJson(texto));
  return completarConFotos(encargo, pedido.fotos);
}

/**
 * Toda foto termina en un producto: la que el Jefe no asignó se vuelve un
 * producto con el nombre del archivo. Y ningún producto usa una foto que no
 * existe o que ya usa otro.
 */
export function completarConFotos(encargo: EncargoEntendido, fotos: string[]): EncargoEntendido {
  const usadas = new Set<number>();
  const productos = encargo.productos.map((p) => {
    const foto = p.foto ?? null;
    if (foto === null || foto >= fotos.length || usadas.has(foto)) return { ...p, foto: null };
    usadas.add(foto);
    return p;
  });
  // Un producto sin foto toma la del archivo que se llama como él.
  for (const p of productos) {
    if (p.foto !== null) continue;
    const i = fotos.findIndex((f, j) => !usadas.has(j) && parecidos(nombreDeArchivo(f), p.nombre));
    if (i >= 0) {
      p.foto = i;
      usadas.add(i);
    }
  }
  fotos.forEach((archivo, i) => {
    if (usadas.has(i) || productos.length >= PRODUCTOS_MAXIMOS) return;
    productos.push({ nombre: nombreDeArchivo(archivo) || `Producto ${productos.length + 1}`, precio: null, tipo: 'producto', foto: i });
  });
  return { ...encargo, productos };
}

/** El alta que espera el resto del equipo y, por cada producto, el número de su foto. */
export function encargoAAlta(encargo: EncargoEntendido): { alta: AltaNegocio; fotoDe: (number | null)[] } {
  const n = encargo.negocio;
  const redes: Record<string, string> = {};
  if (n.whatsapp) redes.whatsapp = n.whatsapp;
  if (n.instagram) redes.instagram = n.instagram;
  if (n.direccion) redes.direccion = n.direccion;
  const productos: ProductoEntrada[] = encargo.productos.map((p) => ({
    tipo: p.tipo,
    nombre: p.nombre.slice(0, 80),
    precio: p.precio ?? null,
    ...(p.notas ? { notas_dueno: p.notas } : {}),
    es_comercial: false,
  }));
  const alta = AltaNegocio.parse({
    negocio: {
      nombre: n.nombre,
      frase: n.frase,
      rubro: n.rubro,
      ...(n.publico ? { publico: n.publico } : {}),
      moneda: n.moneda,
      redes_sociales: redes,
      ...(n.colores.length > 0 || n.notas_marca
        ? { branding_previo: { colores: n.colores, tipografias: [], ...(n.notas_marca ? { notas: n.notas_marca } : {}) } }
        : {}),
    },
    productos,
  });
  return { alta, fotoDe: encargo.productos.map((p) => p.foto ?? null) };
}

// ---------------------------------------------------------------------------
// Los pedidos de cambio
// ---------------------------------------------------------------------------

const nombreDeProducto = z.string().trim().min(1).max(80);

export const AccionDelJefe = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('agregar_producto'), nombre: nombreDeProducto, precio: z.number().nonnegative().nullable().default(null), tipo_oferta: z.enum(['producto', 'servicio']).default('producto'), notas: z.string().trim().max(DESCRIPCION_MAXIMA).optional() }),
  z.object({ tipo: z.literal('cambiar_precio'), producto: nombreDeProducto, precio: z.number().nonnegative().nullable() }),
  z.object({ tipo: z.literal('poner_insignia'), producto: nombreDeProducto, insignia: z.string().trim().max(24).nullable() }),
  z.object({ tipo: z.literal('quitar_producto'), producto: nombreDeProducto }),
  z.object({ tipo: z.literal('volver_a_agregar'), producto: nombreDeProducto }),
  z.object({ tipo: z.literal('renombrar'), producto: nombreDeProducto, nombre: nombreDeProducto }),
  z.object({ tipo: z.literal('mover_de_seccion'), producto: nombreDeProducto, seccion: z.string().trim().min(1).max(80) }),
  z.object({ tipo: z.literal('nueva_imagen'), producto: nombreDeProducto, idea: z.string().trim().max(300).default('') }),
  z.object({ tipo: z.literal('responder'), texto: z.string().trim().min(1).max(400) }),
]);
export type AccionDelJefe = z.infer<typeof AccionDelJefe>;

export const CambioEntendido = z.object({
  acciones: z.array(AccionDelJefe).max(8),
  /** Una frase para la persona: qué va a hacer el equipo. */
  mensaje: z.string().trim().min(1).max(400),
});
export type CambioEntendido = z.infer<typeof CambioEntendido>;

/** Lo que el Jefe necesita saber del catálogo para repartir un pedido. */
export const ContextoDelCambio = z.object({
  negocio: z.string().max(80),
  rubro: z.string().max(60),
  productos: z.array(z.object({ nombre: z.string().max(80), precio: z.number().nullable(), retirado: z.boolean().default(false) })).max(120),
  secciones: z.array(z.string().max(80)).max(60).default([]),
  /** En qué va el equipo: "trabajando" o "terminado". */
  etapa: z.string().max(40).default(''),
});
export type ContextoDelCambio = z.infer<typeof ContextoDelCambio>;

export const PedidoDeCambio = z.object({
  modo: z.literal('cambio'),
  negocio_id: z.string().uuid(),
  texto: z.string().trim().min(2).max(1000),
  contexto: ContextoDelCambio,
});
export type PedidoDeCambio = z.infer<typeof PedidoDeCambio>;

export const INSTRUCCIONES_DEL_CAMBIO = `Eres Catalia, quien coordina al equipo de agentes de Crearticulo. Tu equipo de agentes ya armó (o está armando) el catálogo de un pequeño negocio. La persona te pide un cambio en sus palabras. Conviértelo en acciones para el agente que toca. Usa los nombres de producto EXACTOS de la lista que te paso.

Acciones posibles (tipo y sus datos):
- agregar_producto: nombre, precio (número o null), tipo_oferta ("producto" o "servicio"), notas (lo que dijo del producto). El Redactor escribe su ficha y el Diseñador su imagen.
- cambiar_precio: producto, precio.
- poner_insignia: producto, insignia (un aviso corto como "Oferta", "Nuevo", "Más vendido"; null para quitarlo).
- quitar_producto: producto (sale del catálogo, se puede volver a agregar).
- volver_a_agregar: producto (uno que estaba retirado).
- renombrar: producto, nombre (el nombre nuevo en el catálogo).
- mover_de_seccion: producto, seccion (el nombre exacto de una sección existente).
- nueva_imagen: producto, idea (cómo quiere la imagen: fondo, ambiente). La crea el Fotógrafo con IA.
- responder: texto. Úsala si el pedido no se puede hacer con estas acciones (por ejemplo, cambiar los colores de la marca cuando el catálogo ya está hecho) o si falta un dato: explica en una frase qué sí puedes hacer o qué te falta.

Responde solo con un objeto JSON con las claves acciones (lista) y mensaje (una frase en español, de tú, que diga qué va a hacer el equipo). Ejemplo:
{"acciones":[{"tipo":"cambiar_precio","producto":"Alfajores","precio":3},{"tipo":"agregar_producto","nombre":"Brownie","precio":6,"tipo_oferta":"producto"}],"mensaje":"Subo los alfajores a 3 y le paso el brownie al Redactor y al Diseñador."}`;

export function mensajeDelCambio(pedido: Pick<PedidoDeCambio, 'texto' | 'contexto'>): string {
  const c = pedido.contexto;
  const productos = c.productos.map((p) => `- ${p.nombre}${p.precio !== null ? ` (${p.precio})` : ''}${p.retirado ? ' [retirado]' : ''}`).join('\n');
  return `Negocio: ${c.negocio} (${c.rubro}). Equipo: ${c.etapa || 'sin dato'}.\nProductos:\n${productos || '(ninguno)'}\nSecciones: ${c.secciones.join(', ') || '(ninguna)'}\n\nPedido de la persona:\n"""${pedido.texto}"""`;
}

export async function entenderCambio(modelo: ClienteModelo, pedido: Pick<PedidoDeCambio, 'texto' | 'contexto'>): Promise<CambioEntendido> {
  const texto = await modelo.completar({ sistema: INSTRUCCIONES_DEL_CAMBIO, mensaje: mensajeDelCambio(pedido), maxTokens: 2000 });
  return CambioEntendido.parse(extraerJson(texto));
}

// ---------------------------------------------------------------------------
// Las reglas propias: el Jefe sin modelo
// ---------------------------------------------------------------------------

/** Sin tildes ni mayúsculas, para comparar nombres. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const PALABRAS_VACIAS = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'con', 'y', 'en', 'para', 'por', 'a', 'al']);

function raices(texto: string): string[] {
  return normalizar(texto).split(' ').filter((p) => p.length > 1 && !PALABRAS_VACIAS.has(p)).map((p) => p.replace(/(es|s)$/, ''));
}

/** Dos nombres se refieren a lo mismo si comparten sus palabras importantes ("los alfajores" y "Alfajor de maicena"). */
function parecidos(a: string, b: string): boolean {
  const ra = raices(a);
  const rb = raices(b);
  if (ra.length === 0 || rb.length === 0) return false;
  const [corto, largo] = ra.length <= rb.length ? [ra, rb] : [rb, ra];
  return corto.every((p) => largo.some((q) => q.startsWith(p) || p.startsWith(q)));
}

/** El producto de la lista al que se refiere la persona, o null si ninguno o varios por igual. */
export function buscarProducto<T extends { nombre: string }>(dicho: string, productos: T[]): T | null {
  const d = normalizar(dicho);
  const exacto = productos.find((p) => normalizar(p.nombre) === d);
  if (exacto) return exacto;
  const puntuar = (p: T) => {
    const rd = raices(dicho);
    const rp = raices(p.nombre);
    return rd.filter((x) => rp.some((y) => y.startsWith(x) || x.startsWith(y))).length / Math.max(rd.length, 1);
  };
  const ordenados = productos.map((p) => ({ p, s: puntuar(p) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  if (ordenados.length === 0) return null;
  if (ordenados.length > 1 && ordenados[0]!.s === ordenados[1]!.s && ordenados[0]!.s < 1) return null;
  return ordenados[0]!.p;
}

/** "torta-de-chocolate_01.jpg" → "Torta de chocolate". Una foto de cámara ("IMG_2031") no dice nada. */
export function nombreDeArchivo(archivo: string): string {
  const base = archivo.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (base === '' || /^(img|dsc|pxl|photo|foto|image|imagen|whatsapp image|screenshot|captura)\b/i.test(base)) return '';
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 80);
}

const COLORES: Record<string, string> = {
  rojo: '#C62828', roja: '#C62828', azul: '#1E4E9C', celeste: '#6EC6F0', verde: '#2E7D4F', amarillo: '#F2C230', amarilla: '#F2C230',
  naranja: '#EF7D22', anaranjado: '#EF7D22', rosado: '#F4A7B9', rosada: '#F4A7B9', rosa: '#F4A7B9', fucsia: '#D6247A', morado: '#6A3D9A', morada: '#6A3D9A',
  lila: '#B39DDB', violeta: '#7E57C2', negro: '#1C1917', negra: '#1C1917', blanco: '#FFFFFF', gris: '#78716C', dorado: '#C9A227', dorada: '#C9A227',
  plateado: '#A8A9AD', beige: '#E8D8C3', crema: '#F3E9D2', marron: '#6D4C41', cafe: '#6D4C41', turquesa: '#1FB5A8', vino: '#7B1E3A', burdeos: '#7B1E3A', terracota: '#C0603E', mostaza: '#D9A21B',
};

const RUBROS = [
  'pasteleria', 'panaderia', 'cafeteria', 'restaurante', 'restaurant', 'heladeria', 'juguería', 'jugueria', 'pizzeria', 'polleria', 'cevicheria', 'chifa', 'bodega', 'minimarket', 'tienda',
  'boutique', 'florería', 'floreria', 'barberia', 'peluqueria', 'salon de belleza', 'spa', 'ferreteria', 'joyeria', 'bisuteria', 'libreria', 'jugueteria', 'veterinaria', 'farmacia',
  'optica', 'zapateria', 'carpinteria', 'taller', 'lavanderia', 'imprenta', 'estudio', 'gimnasio', 'academia', 'reposteria', 'chocolateria', 'licoreria', 'mueblería', 'muebleria',
];

const PRECIO = /(?:a|por|en|cuesta|vale|de|:|=)?\s*(?:s\/\.?|us\$|\$|usd|pen|soles?)?\s*(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:soles|sol|lucas|dolares|usd|pesos|s\/)?/i;

function numero(texto: string): number {
  return Number(texto.replace(',', '.'));
}

function capitalizar(texto: string): string {
  const t = texto.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "torta de chocolate a 45 soles" → nombre y precio. */
function leerArticulo(texto: string): { nombre: string; precio: number | null } | null {
  let t = texto.trim().replace(/^(?:y|e|tambien|también|ademas|además)\s+/i, '').replace(/^(?:un|una|unos|unas|el|la|los|las)\s+/i, '');
  let precio: number | null = null;
  const conPrecio = new RegExp(`\\s+${PRECIO.source}\\s*(?:c\\/u|cada uno|cada una|la unidad|el kilo)?\\s*$`, 'i').exec(` ${t}`);
  if (conPrecio && conPrecio[1] && /\d/.test(conPrecio[0])) {
    precio = numero(conPrecio[1]);
    t = ` ${t}`.slice(0, conPrecio.index).trim();
  }
  t = t.replace(/\s+(?:a|por|en|de)$/i, '').trim();
  if (t.length < 2 || t.length > 80 || /^\d+$/.test(t)) return null;
  return { nombre: capitalizar(t), precio };
}

/** Separa una enumeración en sus partes, sin partir los decimales ("2.50"). */
function partes(texto: string): string[] {
  return texto
    .split(/\n|;|,(?!\d)|\s+y\s+(?=[a-záéíóúñ])|\s+e\s+(?=[ií])|\.(?!\d)/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** El Jefe sin modelo: entiende la instrucción con reglas. Siempre devuelve un encargo (con un producto al menos si hay texto o fotos). */
export function entenderEncargoConReglas(texto: string, fotos: string[] = []): EncargoEntendido {
  const plano = texto.replace(/\s+/g, ' ').trim();
  const n = normalizar(plano);

  // El nombre: entre comillas, o después de "se llama", "mi negocio es", "llamado".
  const comillas = /["“«']([^"”»']{2,60})["”»']/.exec(plano);
  const llamado = /(?:se llama|llamad[oa]|mi negocio es|mi tienda es|mi marca es|negocio:|nombre:)\s+([^,.;:\n]{2,60})/i.exec(plano);
  let nombre = (comillas?.[1] ?? llamado?.[1] ?? '').trim().replace(/\s+(?:y|en|que|donde|vendo|vendemos).*$/i, '');

  // El rubro: una palabra conocida, o lo que sigue a "tengo una/un".
  const conocido = RUBROS.find((r) => n.includes(normalizar(r)));
  const tengo = /(?:tengo|tenemos|es)\s+(?:una?|mi)\s+([a-záéíóúñ]+(?:\s+de\s+[a-záéíóúñ]+)?)/i.exec(plano);
  let rubro = conocido ? capitalizar(normalizar(conocido)) : (tengo?.[1] ? capitalizar(tengo[1]) : 'Tienda');
  if (conocido) {
    // Con tilde, como la escribió la persona.
    const original = new RegExp(conocido.normalize('NFD').replace(/[̀-ͯ]/g, '').split('').map((c) => (/[aeiou]/.test(c) ? `[${c}${'áéíóú'['aeiou'.indexOf(c)]}]` : c)).join(''), 'i').exec(plano);
    if (original) rubro = capitalizar(original[0].toLowerCase());
  }
  if (!nombre) {
    // "Dulce Nube, pastelería…" o palabras con mayúscula al inicio.
    const mayusculas = /(?:^|[,.]\s*|(?:llama|es)\s+)((?:[A-ZÁÉÍÓÚÑ][\wáéíóúñ'&]+\s?){1,4})/.exec(plano);
    const candidato = mayusculas?.[1]?.trim() ?? '';
    nombre = candidato && !/^(tengo|vendo|hola|soy|somos|mi|mis|en|tenemos|hacemos|ofrezco)\b/i.test(candidato) ? candidato : `Mi ${rubro.toLowerCase()}`;
  }

  const ciudad = /\ben\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)?)/.exec(plano)?.[1];
  const moneda = /d[oó]lares|usd|us\$/i.test(plano) ? 'USD' : /pesos mexicanos|mxn/i.test(plano) ? 'MXN' : /pesos colombianos|cop\b/i.test(plano) ? 'COP' : 'PEN';
  const whatsapp = /(?:whats?app|wsp|cel(?:ular)?|tel[eé]fono)\D{0,12}(\+?\d[\d\s]{7,14}\d)/i.exec(plano)?.[1]?.replace(/\s/g, '')
    ?? /\b(9\d{2}\s?\d{3}\s?\d{3})\b/.exec(plano)?.[1]?.replace(/\s/g, '');
  const instagram = /(@[a-z0-9._]{2,30})/i.exec(plano)?.[1];
  const colores = [...new Set(n.split(' ').map((p) => COLORES[p]).filter((c): c is string => Boolean(c)))].slice(0, 4);
  const estilo = /(?:estilo|ambiente|que se vea|quiero algo)\s+([^,.;]{3,80})/i.exec(plano)?.[1];

  // Los productos: lo que sigue a "vendo", "ofrezco", "tenemos", "hago"…
  const desde = /\b(?:vendo|vendemos|ofrezco|ofrecemos|preparo|preparamos|hago|hacemos|tengo a la venta|productos?:|servicios?:|carta:|menu:|men[uú]:)\s+/i.exec(plano);
  const productos: ProductoDelEncargo[] = [];
  if (desde) {
    let lista = plano.slice(desde.index + desde[0].length);
    // Hasta donde empieza otra idea (contacto, colores, estilo).
    lista = lista.split(/\.\s+(?=[A-ZÁÉÍÓÚÑ])|\b(?:mi whats|whatsapp|wsp|instagram|quiero que|me gustar[ií]a|los colores|colores|estilo|que se vea)\b/i)[0] ?? lista;
    for (const parte of partes(lista)) {
      const articulo = leerArticulo(parte);
      if (articulo && productos.length < PRODUCTOS_MAXIMOS) {
        const servicio = /\b(corte|clase|sesi[oó]n|asesor[ií]a|manicure|pedicure|masaje|consulta|lavado|reparaci[oó]n|delivery|taller|tour)\b/i.test(articulo.nombre);
        productos.push({ nombre: articulo.nombre, precio: articulo.precio, tipo: servicio ? 'servicio' : 'producto', foto: null });
      }
    }
  } else {
    // Una lista con un producto por línea y su precio al final.
    for (const linea of texto.split('\n').slice(1)) {
      const articulo = leerArticulo(linea);
      if (articulo && articulo.precio !== null) productos.push({ nombre: articulo.nombre, precio: articulo.precio, tipo: 'producto', foto: null });
    }
  }

  const base = {
    negocio: {
      nombre: nombre.slice(0, 80),
      frase: (ciudad ? `${rubro} en ${ciudad}` : productos.length > 0 ? `${rubro}: ${productos.slice(0, 3).map((p) => p.nombre.toLowerCase()).join(', ')}` : rubro).slice(0, 160),
      rubro: rubro.slice(0, 60),
      moneda,
      ...(whatsapp ? { whatsapp } : {}),
      ...(instagram ? { instagram } : {}),
      colores,
      ...(estilo ? { notas_marca: estilo.trim() } : {}),
    },
    productos,
    resumen: 'x',
  };
  const completo = completarConFotos({ ...base, productos: productos.length > 0 || fotos.length > 0 ? productos : [] } as EncargoEntendido, fotos);
  if (completo.productos.length === 0) completo.productos.push({ nombre: `Producto destacado de ${nombre}`.slice(0, 80), precio: null, tipo: 'producto', foto: null });
  const cuantos = completo.productos.length;
  completo.resumen = `Entendí que ${completo.negocio.nombre} es ${articuloDe(completo.negocio.rubro)} ${completo.negocio.rubro.toLowerCase()} con ${cuantos} ${cuantos === 1 ? 'producto' : 'productos'}. Ya le pasé todo a tu equipo: ahora arma tu marca, tus fichas, tus imágenes y tu catálogo.`;
  return EncargoEntendido.parse(completo);
}

function articuloDe(rubro: string): string {
  return /(?:a|ia|ería|dad|ión)$/i.test(rubro.trim()) ? 'una' : 'un';
}

/** El Jefe sin modelo: reparte un pedido de cambio con reglas. */
export function entenderCambioConReglas(texto: string, contexto: ContextoDelCambio): CambioEntendido {
  const acciones: AccionDelJefe[] = [];
  const productos = contexto.productos;
  const nombreReal = (dicho: string) => buscarProducto(dicho, productos)?.nombre ?? null;
  const frases = texto
    .split(/\n|;|\.(?!\d)\s*|,\s*(?=(?:y\s+)?(?:agrega|añade|sube|baja|cambia|pon|quita|saca|elimina|borra|mueve|renombra|vuelve|crea|haz|genera)\b)|\s+y\s+(?=(?:agrega|añade|sube|baja|cambia|pon|quita|saca|elimina|borra|mueve|renombra|vuelve|crea|haz|genera)\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const sinEntender: string[] = [];

  for (const frase of frases) {
    let m: RegExpExecArray | null;
    if ((m = /\b(?:cambia(?:le)?|pon(?:le)?|modifica)\s+(?:el\s+)?nombre\s+(?:de(?:l)?\s+)?(.+?)\s+(?:a|por|como)\s+["“]?(.+?)["”]?$/i.exec(frase))
      || (m = /\brenombra\s+(?:a\s+)?(.+?)\s+(?:a|como|por)\s+["“]?(.+?)["”]?$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) acciones.push({ tipo: 'renombrar', producto: real, nombre: capitalizar(m[2]!).slice(0, 80) });
      else sinEntender.push(m[1]!);
      continue;
    }
    if ((m = /\b(?:mueve|pasa|cambia)\s+(?:a\s+)?(?:el|la|los|las)?\s*(.+?)\s+(?:a|al)\s+(?:la\s+)?secci[oó]n\s+(?:de\s+)?["“]?(.+?)["”]?$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      const seccion = contexto.secciones.find((s) => normalizar(s) === normalizar(m![2]!)) ?? contexto.secciones.find((s) => parecidos(s, m![2]!));
      if (real && seccion) acciones.push({ tipo: 'mover_de_seccion', producto: real, seccion });
      else acciones.push({ tipo: 'responder', texto: `No encontré la sección "${m[2]}". Tus secciones son: ${contexto.secciones.join(', ') || 'todavía ninguna'}.` });
      continue;
    }
    if ((m = /\b(?:otra|nueva|una)\s+(?:imagen|foto)\s+(?:de(?:l)?|para)\s+(?:el|la|los|las)?\s*(.+?)(?:\s+(?:con|en|sobre|que)\s+(.+))?$/i.exec(frase))
      || (m = /\b(?:crea|haz|genera)(?:me)?\s+(?:una\s+)?(?:imagen|foto)\s+(?:de(?:l)?|para)\s+(?:el|la|los|las)?\s*(.+?)(?:\s+(?:con|en|sobre|que)\s+(.+))?$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) acciones.push({ tipo: 'nueva_imagen', producto: real, idea: (m[2] ?? '').trim().slice(0, 300) });
      else sinEntender.push(m[1]!);
      continue;
    }
    if ((m = /\b(?:quita(?:le)?|saca(?:le)?|borra(?:le)?)\s+(?:la\s+)?(?:etiqueta|insignia|el aviso)\s+(?:de(?:l)?|a)\s+(?:el|la|los|las)?\s*(.+)$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) acciones.push({ tipo: 'poner_insignia', producto: real, insignia: null });
      else sinEntender.push(m[1]!);
      continue;
    }
    if ((m = /\bpon(?:le|er)?\s+(?:la\s+)?(?:etiqueta|insignia|aviso)?\s*["“]([^"”]{1,24})["”]\s+(?:a|en)\s+(?:el|la|los|las)?\s*(.+)$/i.exec(frase))
      || (m = /\bpon(?:le|er)?\s+(?:en\s+)?(oferta|nuevo|nueva|promo(?:ci[oó]n)?|m[aá]s vendido|agotado|novedad)\s+(?:a|en)\s+(?:el|la|los|las)?\s*(.+)$/i.exec(frase))) {
      const real = nombreReal(m[2]!);
      if (real) acciones.push({ tipo: 'poner_insignia', producto: real, insignia: capitalizar(m[1]!).slice(0, 24) });
      else sinEntender.push(m[2]!);
      continue;
    }
    if ((m = /^(?:pon(?:le)?|deja)?\s*(?:el|la|los|las)?\s*(.+?)\s+en\s+(oferta|promoci[oó]n)$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) {
        acciones.push({ tipo: 'poner_insignia', producto: real, insignia: capitalizar(m[2]!) });
        continue;
      }
    }
    if ((m = /\b(?:vuelve\s+a\s+(?:agregar|poner|incluir)|regresa|recupera)\s+(?:el|la|los|las)?\s*(.+)$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) acciones.push({ tipo: 'volver_a_agregar', producto: real });
      else sinEntender.push(m[1]!);
      continue;
    }
    if ((m = /\b(?:quita|saca|elimina|borra|retira)(?:le)?\s+(?:del catalogo\s+|del catálogo\s+)?(?:el|la|los|las)?\s*(.+?)(?:\s+del cat[aá]logo)?$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) acciones.push({ tipo: 'quitar_producto', producto: real });
      else sinEntender.push(m[1]!);
      continue;
    }
    if ((m = /\b(?:sube|baja|cambia|pon|deja|actualiza)(?:le)?\s+(?:el\s+precio\s+(?:de(?:l)?\s+)?)?(?:el|la|los|las)?\s*(.+?)\s+(?:a|en)\s+(?:s\/\.?\s*|\$\s*)?(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:soles|sol|d[oó]lares)?$/i.exec(frase))
      || (m = /^(?:el|la|los|las)?\s*(.+?)\s+(?:ahora\s+)?(?:cuesta|cuestan|vale|valen|est[aá]n?\s+a|a)\s+(?:s\/\.?\s*|\$\s*)?(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:soles|sol)?$/i.exec(frase))) {
      const real = nombreReal(m[1]!);
      if (real) {
        acciones.push({ tipo: 'cambiar_precio', producto: real, precio: numero(m[2]!) });
        continue;
      }
      if (!/\b(?:agrega|añade|suma|incluye)\b/i.test(frase)) {
        sinEntender.push(m[1]!);
        continue;
      }
    }
    if ((m = /\b(?:agrega(?:me)?|añade|suma|incluye|a[ñn]ade|nuevo producto:?|tambi[eé]n vendo)\s+(.+)$/i.exec(frase))) {
      for (const parte of partes(m[1]!)) {
        const articulo = leerArticulo(parte.replace(/\s+(?:al|en el)\s+cat[aá]logo$/i, ''));
        if (!articulo) continue;
        if (nombreReal(articulo.nombre) && productos.some((p) => normalizar(p.nombre) === normalizar(articulo.nombre))) {
          acciones.push({ tipo: 'responder', texto: `${articulo.nombre} ya está en tu catálogo.` });
          continue;
        }
        acciones.push({ tipo: 'agregar_producto', nombre: articulo.nombre, precio: articulo.precio, tipo_oferta: 'producto' });
      }
      continue;
    }
    if (/\b(color|colores|marca|logo|tipograf|letra|paleta)\b/i.test(frase)) {
      acciones.push({ tipo: 'responder', texto: 'Tu marca ya quedó armada y por ahora no la cambio desde aquí. Puedo cambiar precios, nombres, avisos, secciones, agregar o quitar productos y crear una imagen nueva de un producto.' });
      continue;
    }
    sinEntender.push(frase);
  }

  if (acciones.length === 0) {
    acciones.push({ tipo: 'responder', texto: 'No entendí qué cambiar. Prueba con algo como "sube los alfajores a 3", "agrega brownie a 6", "quita el cheesecake" o "otra imagen de la torta con fondo rosado".' });
  } else if (sinEntender.length > 0) {
    acciones.push({ tipo: 'responder', texto: `No encontré "${sinEntender[0]}" en tu catálogo.` });
  }
  return CambioEntendido.parse({ acciones: acciones.slice(0, 8), mensaje: resumirAcciones(acciones) });
}

/** Una frase con lo que hará el equipo, para la conversación. */
export function resumirAcciones(acciones: AccionDelJefe[]): string {
  const frases = acciones.flatMap((a) => {
    switch (a.tipo) {
      case 'agregar_producto': return [`agrego ${a.nombre}${a.precio !== null ? ` a ${a.precio}` : ''} y se lo paso al Redactor y al Diseñador`];
      case 'cambiar_precio': return [`dejo ${a.producto} a ${a.precio ?? 'sin precio'}`];
      case 'poner_insignia': return [a.insignia ? `pongo "${a.insignia}" en ${a.producto}` : `quito el aviso de ${a.producto}`];
      case 'quitar_producto': return [`saco ${a.producto} del catálogo`];
      case 'volver_a_agregar': return [`vuelvo a poner ${a.producto}`];
      case 'renombrar': return [`cambio el nombre de ${a.producto} a ${a.nombre}`];
      case 'mover_de_seccion': return [`paso ${a.producto} a ${a.seccion}`];
      case 'nueva_imagen': return [`le pido al Fotógrafo otra imagen de ${a.producto}`];
      case 'responder': return [];
    }
  });
  if (frases.length === 0) return acciones.find((a) => a.tipo === 'responder')?.texto ?? 'Listo.';
  const texto = frases.length === 1 ? frases[0]! : `${frases.slice(0, -1).join(', ')} y ${frases[frases.length - 1]}`;
  return capitalizar(`${texto}.`);
}
