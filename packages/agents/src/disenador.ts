import { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { describirErrores, ROLES_DE_COLOR, TIPOS_DE_OFERTA } from './esquemas.ts';
import { extraerJson, type ClienteModelo, type ImagenParaModelo } from './estratega.ts';

/**
 * HU07: el Diseñador de imagen mira la foto que subió el dueño y decide cómo
 * encuadrarla en el cuadrado del catálogo y cómo corregir la luz y el color.
 *
 * No genera píxeles nuevos: devuelve una composición (encuadre, ajustes y el
 * color de fondo de la marca) que la plantilla aplica sobre la foto original.
 * Así la foto original se conserva siempre, el producto se sigue viendo como
 * es, y el nombre y el precio los dibuja la plantilla como texto, nunca dentro
 * de la imagen (HU07 criterio 2).
 *
 * Si el modelo falla, se reintenta hasta 2 veces y después se usa la foto
 * original tal cual (HU07 criterio 3). Un producto sin foto recibe una pieza
 * tipográfica con los colores de la marca.
 */

/** Cuántas veces se vuelve a intentar con el modelo antes de usar la foto original. */
export const REINTENTOS_DE_IMAGEN = 2;

/** Fotos más pesadas que esto no se mandan al modelo: se usan tal cual. */
export const TAMANO_MAXIMO_PARA_ANALIZAR = 8 * 1024 * 1024;

export const ROLES_DE_FONDO = ROLES_DE_COLOR.filter((rol) => rol !== 'texto');
export type RolDeFondo = (typeof ROLES_DE_FONDO)[number];

/** Recorta un número a un rango, para que un valor un poco fuera de lo pedido no haga fallar el paso. */
const entre = (minimo: number, maximo: number) =>
  z.number({ invalid_type_error: 'Escribe un número' }).transform((n) => Math.min(maximo, Math.max(minimo, n)));

export const Encuadre = z.object({
  /** Dónde está el centro del producto en la foto: 0 es el borde izquierdo y 1 el derecho. */
  centro_x: entre(0, 1),
  /** 0 es el borde de arriba y 1 el de abajo. */
  centro_y: entre(0, 1),
  /** 1 es la foto entera; 2 acerca al doble. */
  zoom: entre(1, 3),
});
export type Encuadre = z.infer<typeof Encuadre>;

export const Ajustes = z.object({
  brillo: entre(0.7, 1.4),
  contraste: entre(0.7, 1.4),
  saturacion: entre(0.6, 1.5),
  /** Negativo enfría, positivo calienta. 0 deja el color como está. */
  calidez: entre(-0.3, 0.3),
});
export type Ajustes = z.infer<typeof Ajustes>;

export const PropuestaDeImagen = z.object({
  encuadre: Encuadre,
  ajustes: Ajustes,
  fondo: z.enum(ROLES_DE_FONDO as [RolDeFondo, ...RolDeFondo[]]),
  /** Qué hizo, en una frase, para que el dueño lo entienda. */
  nota: z.string().trim().min(1, 'Falta la nota').max(200),
  /** Problemas de la foto que el dueño debería saber (borrosa, muy oscura, otra cosa en el cuadro...). */
  avisos: z.array(z.string().trim().min(1).max(160)).max(5).default([]),
});
export type PropuestaDeImagen = z.infer<typeof PropuestaDeImagen>;

/**
 * De dónde salió la pieza:
 * - agente: el Diseñador propuso encuadre y ajustes;
 * - original: el dueño pidió volver a la foto original (HU09);
 * - respaldo: el modelo falló o la foto no se pudo analizar, y se usa la original;
 * - sin_foto: el producto no tiene foto y se usa una pieza tipográfica.
 */
export const ORIGENES_DE_PIEZA = ['agente', 'original', 'respaldo', 'sin_foto'] as const;
export type OrigenDePieza = (typeof ORIGENES_DE_PIEZA)[number];

/** Lo que se muestra al dueño sobre las preferencias usadas en una pieza. */
export const ResumenDePreferencias = z.object({
  /** categoria: correcciones de la misma sección; tipo: de todos sus productos o servicios. */
  alcance: z.enum(['categoria', 'tipo']),
  categoria: z.string().optional(),
  tipo: z.enum(TIPOS_DE_OFERTA),
  correcciones: z.number().int().positive(),
});
export type ResumenDePreferencias = z.infer<typeof ResumenDePreferencias>;

/**
 * El producto recortado en el navegador del dueño, sin servicios de pago, y el
 * fondo de su marca sobre el que se muestra:
 * - estudio: luz suave al centro, como una foto de estudio;
 * - superficie: el producto apoyado sobre una franja de color, como en una repisa;
 * - degradado: del color principal al secundario de la marca;
 * - color: un solo color, el de acento;
 * - formas: luz cálida al centro con círculos, puntos y ondas;
 * - podio: el producto parado sobre un podio de la marca;
 * - foco: un escenario oscuro con un foco de luz;
 * - geometrico: triángulos y franjas en los colores de la marca;
 * - textura: un color suave con una trama fina de puntos.
 */
export const FONDOS_DE_RECORTE = ['estudio', 'superficie', 'degradado', 'color', 'formas', 'podio', 'foco', 'geometrico', 'textura'] as const;
export type FondoDeRecorte = (typeof FONDOS_DE_RECORTE)[number];

export const NOMBRE_DE_FONDO: Record<FondoDeRecorte, string> = {
  estudio: 'Estudio',
  superficie: 'Repisa',
  degradado: 'Degradado',
  color: 'Color de acento',
  formas: 'Formas',
  podio: 'Podio',
  foco: 'Foco de luz',
  geometrico: 'Geométrico',
  textura: 'Textura',
};

/** modelo: el recorte con inteligencia artificial en el navegador; rapido: por el color del fondo de la foto. */
export const METODOS_DE_RECORTE = ['modelo', 'rapido'] as const;

/** Límites del tamaño del producto recortado: 1 es el tamaño que cabe justo en su cuadro. */
export const ESCALA_MINIMA_DEL_RECORTE = 0.4;
export const ESCALA_MAXIMA_DEL_RECORTE = 1.6;
/** Cuánto puede salirse el producto de su cuadro, en fracciones del cuadro. */
export const DESPLAZAMIENTO_MAXIMO_DEL_RECORTE = 0.5;

/**
 * Dónde puso el dueño el producto recortado: corrimiento horizontal y vertical
 * en fracciones de su cuadro (0 es el centro, apoyado abajo) y tamaño (1 es el
 * que cabe justo). Se aplica igual en la pantalla, los JPG y el PDF.
 */
export const PosicionDeRecorte = z.object({
  x: z.number().min(-DESPLAZAMIENTO_MAXIMO_DEL_RECORTE).max(DESPLAZAMIENTO_MAXIMO_DEL_RECORTE).default(0),
  y: z.number().min(-DESPLAZAMIENTO_MAXIMO_DEL_RECORTE).max(DESPLAZAMIENTO_MAXIMO_DEL_RECORTE).default(0),
  escala: z.number().min(ESCALA_MINIMA_DEL_RECORTE).max(ESCALA_MAXIMA_DEL_RECORTE).default(1),
});
export type PosicionDeRecorte = z.infer<typeof PosicionDeRecorte>;
export const POSICION_INICIAL_DEL_RECORTE: PosicionDeRecorte = { x: 0, y: 0, escala: 1 };

/** Lleva una posición a sus límites, para que el producto no se pierda fuera de la imagen. */
export function acotarPosicionDeRecorte(p: PosicionDeRecorte): PosicionDeRecorte {
  const acotar = (n: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0)) * 1000) / 1000;
  const d = DESPLAZAMIENTO_MAXIMO_DEL_RECORTE;
  return {
    x: acotar(p.x, -d, d),
    y: acotar(p.y, -d, d),
    escala: acotar(Number.isFinite(p.escala) ? p.escala : 1, ESCALA_MINIMA_DEL_RECORTE, ESCALA_MAXIMA_DEL_RECORTE),
  };
}

/** La posición que se guarda: acotada, y ninguna si es la inicial (centrado y tamaño justo). */
export function posicionAGuardar(p: PosicionDeRecorte | undefined): PosicionDeRecorte | undefined {
  if (!p) return undefined;
  const acotada = acotarPosicionDeRecorte(p);
  return mismaPosicionDeRecorte(acotada, POSICION_INICIAL_DEL_RECORTE) ? undefined : acotada;
}

export function mismaPosicionDeRecorte(a: PosicionDeRecorte | undefined, b: PosicionDeRecorte | undefined): boolean {
  const [p, q] = [a ?? POSICION_INICIAL_DEL_RECORTE, b ?? POSICION_INICIAL_DEL_RECORTE];
  return p.x === q.x && p.y === q.y && p.escala === q.escala;
}

export const Recorte = z.object({
  /** Dónde quedó el PNG recortado, en la carpeta de fotos del negocio. */
  ruta: z.string().trim().min(1).max(300),
  fondo: z.enum(FONDOS_DE_RECORTE),
  metodo: z.enum(METODOS_DE_RECORTE).default('modelo'),
  /** Sin posición, el producto va centrado y del tamaño que cabe justo. */
  posicion: PosicionDeRecorte.optional(),
});
export type Recorte = z.infer<typeof Recorte>;

export const Composicion = PropuestaDeImagen.extend({
  origen: z.enum(ORIGENES_DE_PIEZA),
  /** Por qué se usó la original o no hay foto, cuando corresponde. */
  motivo: z.string().max(200).optional(),
  /** Las correcciones anteriores del dueño que el Diseñador tuvo en cuenta, si hubo. */
  preferencias: ResumenDePreferencias.optional(),
  /** El producto sin el fondo de la foto, sobre un fondo de la marca. Lo hace el dueño en su navegador. */
  recorte: Recorte.optional(),
  /** Una escena generada con IA que el dueño eligió como imagen del producto. Gana al recorte. */
  escena: z.object({ id: z.string(), ruta: z.string().min(1) }).optional(),
});
export type Composicion = z.infer<typeof Composicion>;

export const ENCUADRE_ENTERO: Encuadre = { centro_x: 0.5, centro_y: 0.5, zoom: 1 };
export const AJUSTES_NEUTROS: Ajustes = { brillo: 1, contraste: 1, saturacion: 1, calidez: 0 };

/** La foto original tal cual, centrada en el cuadrado. */
export function composicionOriginal(origen: 'original' | 'respaldo', motivo?: string): Composicion {
  return {
    origen,
    encuadre: { ...ENCUADRE_ENTERO },
    ajustes: { ...AJUSTES_NEUTROS },
    fondo: 'fondo',
    nota: origen === 'original' ? 'Foto original, sin cambios.' : 'Usamos tu foto original sin cambios.',
    avisos: [],
    ...(motivo ? { motivo } : {}),
  };
}

export function composicionSinFoto(): Composicion {
  return {
    origen: 'sin_foto',
    encuadre: { ...ENCUADRE_ENTERO },
    ajustes: { ...AJUSTES_NEUTROS },
    fondo: 'primario',
    nota: 'Sin foto: usamos el nombre con los colores de tu marca.',
    avisos: [],
    motivo: 'Este producto no tiene foto.',
  };
}

// ---------------------------------------------------------------------------
// Preferencias del dueño por tipo de producto
// ---------------------------------------------------------------------------

/**
 * Cada decisión del dueño sobre una pieza deja una corrección guardada, con la
 * sección (categoría) y el tipo de oferta del producto en ese momento:
 * - aprobada: aceptó la propuesta del Diseñador;
 * - original: prefirió su foto original;
 * - otra: pidió otra versión, con un comentario.
 * El Diseñador lee las correcciones de la misma sección (o, si no hay, de los
 * productos o servicios del negocio) como preferencias para la siguiente pieza.
 */
export const CLASES_DE_CORRECCION = ['aprobada', 'original', 'otra'] as const;
export type ClaseDeCorreccion = (typeof CLASES_DE_CORRECCION)[number];

/** Cuántas correcciones, las más recientes del grupo, se resumen. */
export const CORRECCIONES_POR_GRUPO = 20;
/** Cuántos comentarios del dueño se le pasan al Diseñador. */
export const COMENTARIOS_EN_PREFERENCIAS = 5;

export interface CorreccionDeImagen {
  clase: ClaseDeCorreccion;
  categoria_id: string | null;
  tipo_oferta: string;
  comentario: string | null;
  /** La composición que el dueño juzgó. */
  composicion: unknown;
  created_at: string;
}

const AjustesPromedio = z.object({
  cuantas: z.number().int().positive(),
  zoom: z.number(),
  ajustes: z.object({ brillo: z.number(), contraste: z.number(), saturacion: z.number(), calidez: z.number() }),
  fondo: z.string().optional(),
});
export type AjustesPromedio = z.infer<typeof AjustesPromedio>;

export const PreferenciasDeImagen = ResumenDePreferencias.extend({
  aprobadas: z.number().int().nonnegative(),
  originales: z.number().int().nonnegative(),
  otras: z.number().int().nonnegative(),
  /** Lo que pidió al pedir otra versión, lo más reciente primero. */
  comentarios: z.array(z.string()).max(COMENTARIOS_EN_PREFERENCIAS),
  /** Promedio de las propuestas que aprobó. */
  aceptado: AjustesPromedio.optional(),
  /** Promedio de las propuestas que cambió por la original o pidió rehacer. */
  rechazado: AjustesPromedio.optional(),
});
export type PreferenciasDeImagen = z.infer<typeof PreferenciasDeImagen>;

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Promedio de encuadre y ajustes de varias propuestas del Diseñador, y su fondo más usado. */
export function promediarPropuestas(composiciones: unknown[]): AjustesPromedio | undefined {
  const propuestas = composiciones
    .map((c) => Composicion.safeParse(c))
    .filter((l) => l.success && l.data.origen === 'agente')
    .map((l) => l.data!);
  if (propuestas.length === 0) return undefined;
  const media = (valor: (p: Composicion) => number) =>
    redondear(propuestas.reduce((suma, p) => suma + valor(p), 0) / propuestas.length);
  const veces = new Map<string, number>();
  for (const p of propuestas) veces.set(p.fondo, (veces.get(p.fondo) ?? 0) + 1);
  let fondo: string | undefined;
  for (const [rol, n] of veces) if (!fondo || n > veces.get(fondo)!) fondo = rol;
  return {
    cuantas: propuestas.length,
    zoom: media((p) => p.encuadre.zoom),
    ajustes: {
      brillo: media((p) => p.ajustes.brillo),
      contraste: media((p) => p.ajustes.contraste),
      saturacion: media((p) => p.ajustes.saturacion),
      calidez: media((p) => p.ajustes.calidez),
    },
    ...(fondo ? { fondo } : {}),
  };
}

/**
 * Resume las correcciones del dueño para un producto: primero las de su misma
 * sección; si en esa sección todavía no decidió nada, las de todos sus
 * productos (o servicios). Devuelve null si no hay ninguna.
 */
export function resumirPreferencias(
  correcciones: CorreccionDeImagen[],
  producto: { tipo?: string | null; categoria_id?: string | null; categoria?: string | null },
  opciones: { sinComentario?: string | null } = {},
): PreferenciasDeImagen | null {
  const tipo = producto.tipo === 'servicio' ? 'servicio' : 'producto';
  const recientes = [...correcciones].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const deCategoria = producto.categoria_id ? recientes.filter((c) => c.categoria_id === producto.categoria_id) : [];
  const alcance = deCategoria.length > 0 ? 'categoria' : 'tipo';
  const grupo = (alcance === 'categoria'
    ? deCategoria
    : recientes.filter((c) => (c.tipo_oferta === 'servicio' ? 'servicio' : 'producto') === tipo)
  ).slice(0, CORRECCIONES_POR_GRUPO);
  if (grupo.length === 0) return null;

  const omitir = opciones.sinComentario?.trim().toLowerCase();
  const vistos = new Set<string>();
  const comentarios: string[] = [];
  for (const c of grupo) {
    const comentario = c.clase === 'otra' ? c.comentario?.trim() : '';
    if (!comentario) continue;
    const clave = comentario.toLowerCase();
    if (clave === omitir || vistos.has(clave)) continue;
    vistos.add(clave);
    comentarios.push(comentario.slice(0, 300));
    if (comentarios.length === COMENTARIOS_EN_PREFERENCIAS) break;
  }

  const cuenta = (clase: ClaseDeCorreccion) => grupo.filter((c) => c.clase === clase).length;
  const aceptado = promediarPropuestas(grupo.filter((c) => c.clase === 'aprobada').map((c) => c.composicion));
  const rechazado = promediarPropuestas(grupo.filter((c) => c.clase !== 'aprobada').map((c) => c.composicion));
  return {
    alcance,
    ...(alcance === 'categoria' && producto.categoria ? { categoria: producto.categoria } : {}),
    tipo,
    correcciones: grupo.length,
    aprobadas: cuenta('aprobada'),
    originales: cuenta('original'),
    otras: cuenta('otra'),
    comentarios,
    ...(aceptado ? { aceptado } : {}),
    ...(rechazado ? { rechazado } : {}),
  };
}

const describirAjustes = (a: AjustesPromedio) =>
  `zoom ${a.zoom}, brillo ${a.ajustes.brillo}, contraste ${a.ajustes.contraste}, ` +
  `saturación ${a.ajustes.saturacion}, calidez ${a.ajustes.calidez}` +
  (a.fondo ? `, fondo más usado: ${a.fondo}` : '');

/** Una línea para el dueño sobre las correcciones que el Diseñador tuvo en cuenta. */
export function textoDePreferenciasUsadas(p: ResumenDePreferencias): string {
  const decisiones = p.correcciones === 1 ? 'tu decisión anterior' : `tus ${p.correcciones} decisiones anteriores`;
  const sobre = p.alcance === 'categoria' && p.categoria
    ? `en ${p.categoria}`
    : `en tus ${p.tipo === 'servicio' ? 'servicios' : 'productos'}`;
  return `Tuvimos en cuenta ${decisiones} ${sobre}.`;
}

/** Las preferencias como texto para el Diseñador. */
export function textoDePreferencias(p: PreferenciasDeImagen): string {
  const deQue = p.alcance === 'categoria'
    ? `los ${p.tipo === 'servicio' ? 'servicios' : 'productos'} de la sección "${p.categoria ?? 'esta sección'}"`
    : `todos sus ${p.tipo === 'servicio' ? 'servicios' : 'productos'}`;
  const lineas = [
    `Preferencias del dueño para ${deQue}, según sus últimas ${p.correcciones} decisiones sobre imágenes:`,
    `- Aprobó ${p.aprobadas}, volvió a su foto original ${p.originales} y pidió otra versión ${p.otras}.`,
  ];
  if (p.comentarios.length > 0) {
    lineas.push(`- Lo que pidió antes: ${p.comentarios.map((c) => `"${c}"`).join('; ')}`);
  }
  if (p.aceptado) lineas.push(`- Ajustes que aprobó (promedio de ${p.aceptado.cuantas}): ${describirAjustes(p.aceptado)}.`);
  if (p.rechazado) lineas.push(`- Ajustes que no le gustaron (promedio de ${p.rechazado.cuantas}): ${describirAjustes(p.rechazado)}.`);
  if (p.originales > p.aprobadas) {
    lineas.push('- Suele preferir su foto original: haz cambios muy suaves y acerca poco.');
  }
  return lineas.join('\n');
}

// ---------------------------------------------------------------------------
// Contrato de entrada
// ---------------------------------------------------------------------------

export const EntradaDisenador = z.object({
  negocio: z.object({ nombre: z.string(), rubro: z.string() }),
  marca: z.object({
    estilo: z.string(),
    /** Los colores de la marca que se pueden usar de fondo, con su rol. */
    fondos: z.array(z.object({ rol: z.enum(ROLES_DE_FONDO as [RolDeFondo, ...RolDeFondo[]]), hex: z.string() })).min(1),
  }),
  producto: z.object({ tipo: z.enum(TIPOS_DE_OFERTA).default('producto'), nombre: z.string() }),
  /** Lo que pidió el dueño al rechazar la propuesta anterior (HU09). */
  feedback: z.string().optional(),
  /** La propuesta que el dueño pidió cambiar: la nueva tiene que verse distinta. */
  anterior: PropuestaDeImagen.pick({ encuadre: true, ajustes: true, fondo: true }).optional(),
  /** Lo que el dueño corrigió antes en imágenes del mismo tipo de producto. */
  preferencias: PreferenciasDeImagen.optional(),
});
export type EntradaDisenador = z.infer<typeof EntradaDisenador>;

export function construirEntradaDisenador(datos: {
  negocio: { nombre: string; rubro: string };
  marca: { estilo: string | null; paleta: { rol: string; hex: string }[] };
  producto: { tipo?: string | null; nombre: string };
  feedback?: string | null;
  /** La composición de la pieza que el dueño pidió rehacer. */
  anterior?: unknown;
  preferencias?: PreferenciasDeImagen | null;
}): EntradaDisenador {
  const anterior = Composicion.safeParse(datos.anterior);
  return EntradaDisenador.parse({
    negocio: { nombre: datos.negocio.nombre, rubro: datos.negocio.rubro },
    marca: {
      estilo: datos.marca.estilo ?? '',
      fondos: datos.marca.paleta.filter((c) => (ROLES_DE_FONDO as readonly string[]).includes(c.rol)),
    },
    producto: { tipo: datos.producto.tipo === 'servicio' ? 'servicio' : 'producto', nombre: datos.producto.nombre },
    feedback: datos.feedback?.trim() || undefined,
    anterior: anterior.success
      ? { encuadre: anterior.data.encuadre, ajustes: anterior.data.ajustes, fondo: anterior.data.fondo }
      : undefined,
    preferencias: datos.preferencias ?? undefined,
  });
}

export const SISTEMA_DISENADOR = `Eres el Diseñador de imagen de Crearticulo. Recibes la foto que tomó el dueño de un pequeño negocio y decides cómo mostrarla en un cuadrado del catálogo, sin cambiar cómo es lo que vende.

No dibujas ni generas una imagen nueva. Solo eliges el encuadre, ajustes suaves de luz y color, y el color de fondo de la marca que va detrás. Respondes solo con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "encuadre": { "centro_x": <0 a 1>, "centro_y": <0 a 1>, "zoom": <1 a 3> },
  "ajustes": { "brillo": <0.7 a 1.4>, "contraste": <0.7 a 1.4>, "saturacion": <0.6 a 1.5>, "calidez": <-0.3 a 0.3> },
  "fondo": "<uno de los roles de color que te paso>",
  "nota": "<qué hiciste, en una frase corta para el dueño>",
  "avisos": ["<problema de la foto que el dueño debería saber>"]
}

Reglas:
- centro_x y centro_y marcan el centro de lo que se vende en la foto (0,0 es la esquina de arriba a la izquierda; 1,1 la de abajo a la derecha).
- zoom acerca para que el producto ocupe cerca del 70 % del cuadrado sin cortarlo. Si ya ocupa casi toda la foto, usa 1.
- Los ajustes son suaves: corrigen una foto oscura, apagada o con luz amarilla, pero no cambian el color real del producto. 1 y 0 dejan la foto como está.
- Si es un servicio y la foto muestra el lugar o a personas, encuadra la experiencia, no a una persona en primer plano.
- En "avisos" pon solo problemas reales: foto borrosa, muy oscura, el producto cortado, otra cosa ocupa el cuadro, hay texto o una marca de agua, o se ve la cara de una persona. Si no hay, deja la lista vacía.
- Si hay un comentario del dueño sobre la propuesta anterior, atiéndelo, y haz que la nueva se vea distinta a simple vista: cambia el encuadre (zoom o centro), el fondo o los ajustes según lo que pidió. No repitas la propuesta anterior.
- No puedes cambiar lo que aparece en la foto: no pones otros lugares o paisajes detrás, no agregas ni quitas objetos o personas y no cambias el ángulo de la cámara. Si el comentario pide algo así, haz el cambio posible más cercano y explícalo en "avisos" en una frase: qué no se puede con esta foto y que puede subir una foto que ya lo muestre.
- Si te paso preferencias del dueño para este tipo de producto, síguelas: repite lo que aprobó, evita lo que no le gustó y atiende lo que pidió antes, mientras tenga sentido para esta foto. El comentario sobre la propuesta anterior manda sobre las preferencias. Si las seguiste, dilo en la nota en pocas palabras.
- Escribe en español neutro.`;

type PartesVisibles = Pick<PropuestaDeImagen, 'encuadre' | 'ajustes' | 'fondo'>;

function describirPropuesta(p: PartesVisibles): string {
  return `zoom ${p.encuadre.zoom}, centro (${p.encuadre.centro_x}, ${p.encuadre.centro_y}), ` +
    `brillo ${p.ajustes.brillo}, contraste ${p.ajustes.contraste}, saturación ${p.ajustes.saturacion}, ` +
    `calidez ${p.ajustes.calidez}, fondo ${p.fondo}`;
}

/**
 * Si una propuesta nueva se nota distinta de la anterior. Diferencias más
 * chicas que estas no se ven en el cuadrado del catálogo, y el dueño siente que
 * pedir otra no hizo nada.
 */
export function seNotaElCambio(nueva: PartesVisibles, anterior: PartesVisibles): boolean {
  const distinto = (a: number, b: number, umbral: number) => Math.abs(a - b) >= umbral - 1e-9;
  return nueva.fondo !== anterior.fondo
    || distinto(nueva.encuadre.zoom, anterior.encuadre.zoom, 0.15)
    || distinto(nueva.encuadre.centro_x, anterior.encuadre.centro_x, 0.08)
    || distinto(nueva.encuadre.centro_y, anterior.encuadre.centro_y, 0.08)
    || distinto(nueva.ajustes.brillo, anterior.ajustes.brillo, 0.1)
    || distinto(nueva.ajustes.contraste, anterior.ajustes.contraste, 0.1)
    || distinto(nueva.ajustes.saturacion, anterior.ajustes.saturacion, 0.15)
    || distinto(nueva.ajustes.calidez, anterior.ajustes.calidez, 0.08);
}

export const AVISO_SIN_CAMBIO_VISIBLE =
  'Con esta foto no encontramos un cambio que se note más. Si subes otra foto, podemos probar con ella.';

export function mensajeDisenador(entrada: EntradaDisenador): string {
  return [
    `Negocio: ${entrada.negocio.nombre} (${entrada.negocio.rubro})`,
    `Estilo de la marca: ${entrada.marca.estilo}`,
    `Colores que puedes usar de fondo: ${entrada.marca.fondos.map((c) => `${c.rol} ${c.hex}`).join(', ')}`,
    `${entrada.producto.tipo === 'servicio' ? 'Servicio' : 'Producto'}: ${entrada.producto.nombre}`,
    entrada.anterior ? `Tu propuesta anterior, que el dueño pidió cambiar: ${describirPropuesta(entrada.anterior)}` : '',
    entrada.preferencias ? textoDePreferencias(entrada.preferencias) : '',
    entrada.feedback ? `Comentario del dueño sobre la propuesta anterior: ${entrada.feedback}` : '',
    'La foto va adjunta. Decide el encuadre, los ajustes y el fondo.',
  ].filter(Boolean).join('\n\n');
}

export interface ResultadoDisenador {
  composicion: Composicion;
  /** Llamadas al modelo, contando los reintentos. 0 si no se llamó. */
  llamadas: number;
  /** El error del último intento, si se terminó usando la foto original. */
  error?: string;
}

/**
 * Propone la composición de una pieza. Nunca falla por culpa del modelo: tras
 * los reintentos devuelve la foto original con el motivo.
 */
export async function disenarPieza(
  entradaSinValidar: unknown,
  imagen: ImagenParaModelo | null,
  cliente: ClienteModelo,
): Promise<ResultadoDisenador> {
  const lectura = EntradaDisenador.safeParse(entradaSinValidar);
  if (!lectura.success) {
    throw new ErrorDeAgente('entrada_invalida', 'La entrada del Diseñador no es válida', describirErrores(lectura.error));
  }
  if (!imagen) return { composicion: composicionSinFoto(), llamadas: 0 };

  const entrada = lectura.data;
  const fondosPermitidos = new Set(entrada.marca.fondos.map((c) => c.rol));
  const esquema = PropuestaDeImagen.superRefine((propuesta, ctx) => {
    if (!fondosPermitidos.has(propuesta.fondo)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fondo'],
        message: `El fondo debe ser uno de estos roles: ${[...fondosPermitidos].join(', ')}`,
      });
    }
  });
  const anterior = entrada.anterior;
  // Una propuesta válida pero casi igual a la que el dueño pidió cambiar: se
  // vuelve a pedir, y si no aparece otra mejor se usa con un aviso.
  let casiIgual: PropuestaDeImagen | null = null;
  // Qué correcciones anteriores tuvo en cuenta, para contárselo al dueño.
  const preferencias = entrada.preferencias
    ? { preferencias: ResumenDePreferencias.parse(entrada.preferencias) }
    : {};

  // Un intento y hasta 2 reintentos (HU07 criterio 3). Si la respuesta no
  // cumple, el reintento le dice al modelo qué falló.
  let llamadas = 0;
  let ultimoError = '';
  let correccion = '';
  for (let intento = 0; intento <= REINTENTOS_DE_IMAGEN; intento += 1) {
    llamadas += 1;
    let texto: string;
    try {
      texto = await cliente.completar({
        sistema: SISTEMA_DISENADOR,
        mensaje: mensajeDisenador(entrada) + correccion,
        maxTokens: 600,
        imagenes: [imagen],
      });
    } catch (error) {
      ultimoError = (error as Error).message;
      correccion = '';
      continue;
    }
    let datos: unknown;
    try {
      datos = extraerJson(texto);
    } catch (error) {
      ultimoError = (error as Error).message;
      correccion = `\n\nTu respuesta anterior no era un JSON válido. Responde solo con el JSON.`;
      continue;
    }
    const resultado = esquema.safeParse(datos);
    if (resultado.success && anterior && !seNotaElCambio(resultado.data, anterior)) {
      casiIgual = resultado.data;
      ultimoError = 'la propuesta era casi igual a la anterior';
      correccion = '\n\nTu respuesta anterior se ve casi igual a la propuesta que el dueño pidió cambiar. ' +
        'Cambia de forma que se note el encuadre (zoom o centro), el fondo o los ajustes, según su comentario. Responde solo con el JSON.';
      continue;
    }
    if (resultado.success) return { composicion: { ...resultado.data, origen: 'agente', ...preferencias }, llamadas };
    const errores = describirErrores(resultado.error);
    ultimoError = errores.join('; ');
    correccion = `\n\nTu respuesta anterior no cumplió estas reglas:\n- ${errores.join('\n- ')}\nResponde de nuevo solo con el JSON corregido.`;
  }
  if (casiIgual) {
    const avisos = [...casiIgual.avisos.filter((a) => a !== AVISO_SIN_CAMBIO_VISIBLE), AVISO_SIN_CAMBIO_VISIBLE].slice(-5);
    return { composicion: { ...casiIgual, avisos, origen: 'agente', ...preferencias }, llamadas, error: ultimoError };
  }
  return {
    composicion: composicionOriginal('respaldo', 'No pudimos analizar la foto, así que la dejamos como la subiste.'),
    llamadas,
    error: ultimoError,
  };
}

/** Tipo de archivo de una foto a partir de su nombre, para mandársela al modelo. */
export function tipoDeImagen(ruta: string): string {
  const extension = (ruta.split('.').pop() ?? '').toLowerCase();
  switch (extension) {
    case 'png': return 'image/png';
    case 'webp': return 'image/webp';
    case 'heic': return 'image/heic';
    case 'heif': return 'image/heif';
    default: return 'image/jpeg';
  }
}

/** Base64 de un archivo, por partes para no agotar la pila con fotos grandes. */
export function aBase64(bytes: Uint8Array): string {
  let binario = '';
  const parte = 0x8000;
  for (let i = 0; i < bytes.length; i += parte) {
    binario += String.fromCharCode(...bytes.subarray(i, i + parte));
  }
  return btoa(binario);
}

// ---------------------------------------------------------------------------
// HU09: lo que el dueño decide sobre cada pieza
// ---------------------------------------------------------------------------

export const DECISIONES_DE_PIEZA = ['aprobar', 'usar_original', 'pedir_otra'] as const;
export type DecisionDePieza = (typeof DECISIONES_DE_PIEZA)[number];

export interface Pieza {
  id: string;
  producto_id: string | null;
  foto_id: string | null;
  composicion: Composicion;
  aprobada: boolean | null;
  created_at: string;
}

/** La pieza vigente de cada producto: la más reciente. */
export function piezasVigentes<T extends Pick<Pieza, 'producto_id' | 'created_at'>>(piezas: T[]): T[] {
  const ultima = new Map<string, T>();
  for (const pieza of piezas) {
    if (!pieza.producto_id) continue;
    const actual = ultima.get(pieza.producto_id);
    if (!actual || Date.parse(pieza.created_at) >= Date.parse(actual.created_at)) ultima.set(pieza.producto_id, pieza);
  }
  return [...ultima.values()];
}

/** Cuántas piezas vigentes faltan decidir. El catálogo solo se arma cuando no queda ninguna (HU09). */
export function piezasPorDecidir(piezas: Pick<Pieza, 'aprobada'>[]): number {
  return piezas.filter((p) => p.aprobada !== true).length;
}

/** Una fila para guardar en correcciones_imagen. */
export interface FilaDeCorreccion {
  producto_id: string;
  pieza_id: string;
  categoria_id: string | null;
  tipo_oferta: 'producto' | 'servicio';
  clase: ClaseDeCorreccion;
  comentario: string | null;
  composicion: unknown;
  en_bloque: boolean;
}

/**
 * Las correcciones que deja una decisión del dueño. Aprobar o volver a la
 * original solo dice algo si la pieza era una propuesta del Diseñador; pedir
 * otra siempre se guarda, porque el comentario dice qué quiere.
 */
export function correccionesDeDecision(
  piezas: { id: string; producto_id: string | null; composicion: unknown }[],
  productos: { id: string; tipo?: string | null; categoria_id?: string | null }[],
  clase: ClaseDeCorreccion,
  opciones: { comentario?: string | null; enBloque?: boolean } = {},
): FilaDeCorreccion[] {
  const porId = new Map(productos.map((p) => [p.id, p]));
  const filas: FilaDeCorreccion[] = [];
  for (const pieza of piezas) {
    const producto = pieza.producto_id ? porId.get(pieza.producto_id) : undefined;
    if (!producto) continue;
    const lectura = Composicion.safeParse(pieza.composicion);
    const delAgente = lectura.success && lectura.data.origen === 'agente';
    if (clase !== 'otra' && !delAgente) continue;
    const comentario = clase === 'otra' ? opciones.comentario?.trim() || null : null;
    if (clase === 'otra' && !comentario) continue;
    filas.push({
      producto_id: producto.id,
      pieza_id: pieza.id,
      categoria_id: producto.categoria_id ?? null,
      tipo_oferta: producto.tipo === 'servicio' ? 'servicio' : 'producto',
      clase,
      comentario,
      composicion: pieza.composicion,
      en_bloque: opciones.enBloque ?? false,
    });
  }
  return filas;
}

/** La sección vigente de cada producto: la de la versión más nueva de su ficha. */
export function categoriaVigente(fichas: { producto_id: string; version: number; categoria_id: string | null }[]): Map<string, string | null> {
  const ultima = new Map<string, { version: number; categoria_id: string | null }>();
  for (const f of fichas) {
    const actual = ultima.get(f.producto_id);
    if (!actual || f.version > actual.version) ultima.set(f.producto_id, f);
  }
  return new Map([...ultima].map(([id, f]) => [id, f.categoria_id]));
}
