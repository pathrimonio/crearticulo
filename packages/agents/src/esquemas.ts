import { z } from 'zod';
import { NIVEL_POR_DEFECTO, NivelDeDetalle } from './niveles.ts';
import './errores-es.ts';
import { contraste, CONTRASTE_MINIMO } from './contraste.ts';
import { Presentacion } from './presentacion.ts';
import { TIPOGRAFIAS_DISPONIBLES } from './tipografias.ts';

// ---------------------------------------------------------------------------
// HU01: alta de negocio, productos o servicios, y fotos
// ---------------------------------------------------------------------------

const textoObligatorio = (max: number, campo: string) =>
  z
    .string({ required_error: `Falta ${campo}` })
    .trim()
    .min(1, `Falta ${campo}`)
    .max(max, `${campo.charAt(0).toUpperCase()}${campo.slice(1)} admite hasta ${max} caracteres`);

export const colorHex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color en formato #RRGGBB');

export const RedesSociales = z
  .object({
    instagram: z.string().trim().max(100).optional(),
    facebook: z.string().trim().max(200).optional(),
    tiktok: z.string().trim().max(100).optional(),
    whatsapp: z.string().trim().max(30).optional(),
    web: z.string().trim().max(200).optional(),
    /** La dirección del local, para los flyers. No es una red, pero viaja con los contactos. */
    direccion: z.string().trim().max(160).optional(),
  })
  .default({});
export type RedesSociales = z.infer<typeof RedesSociales>;

export const BrandingPrevio = z.object({
  colores: z.array(colorHex).max(6).default([]),
  tipografias: z.array(z.string().trim().min(1).max(60)).max(2).default([]),
  notas: z.string().trim().max(400).optional(),
  logo_ruta: z.string().max(300).optional(),
});
export type BrandingPrevio = z.infer<typeof BrandingPrevio>;

export const NegocioEntrada = z.object({
  nombre: textoObligatorio(80, 'el nombre del negocio'),
  frase: textoObligatorio(160, 'la frase del negocio'),
  rubro: textoObligatorio(60, 'el rubro'),
  publico: z.string().trim().max(200).optional(),
  moneda: z.string().regex(/^[A-Z]{3}$/, 'Moneda de 3 letras, por ejemplo PEN').default('PEN'),
  redes_sociales: RedesSociales,
  branding_previo: BrandingPrevio.optional(),
});
export type NegocioEntrada = z.infer<typeof NegocioEntrada>;

/** Un negocio puede vender productos, servicios o ambos. */
export const TIPOS_DE_OFERTA = ['producto', 'servicio'] as const;
export type TipoDeOferta = (typeof TIPOS_DE_OFERTA)[number];

/** La descripción que escribe el dueño de cada producto o servicio. */
export const DESCRIPCION_MAXIMA = 1000;

/** Un enlace que el dueño pega: solo https, para leerlo sin riesgos. */
export const enlaceWeb = z
  .string()
  .trim()
  .max(500, 'El enlace admite hasta 500 caracteres')
  .url('Pega el enlace completo, empezando con https://')
  .refine((url) => url.startsWith('https://'), 'El enlace debe empezar con https://');

export const ProductoEntrada = z
  .object({
    tipo: z.enum(TIPOS_DE_OFERTA).default('producto'),
    nombre: textoObligatorio(80, 'el nombre del producto o servicio'),
    precio: z
      .number({ invalid_type_error: 'Escribe el precio solo con números, por ejemplo 25.50, o déjalo vacío' })
      .nonnegative('El precio no puede ser negativo')
      .nullable()
      .optional(),
    /** La descripción del dueño: qué es, cómo es, qué incluye. */
    notas_dueno: z.string().trim().max(DESCRIPCION_MAXIMA, `La descripción admite hasta ${DESCRIPCION_MAXIMA} caracteres`).optional(),
    /** Un producto de una marca que existe en el mercado (no hecho por el negocio). */
    es_comercial: z.boolean().default(false),
    /** Marca y modelo tal como los conoce el dueño, para buscar el producto exacto. */
    marca_modelo: z.string().trim().max(120, 'La marca y el modelo admiten hasta 120 caracteres').optional(),
    /** La página del producto en el sitio de la marca, si el dueño la conoce. */
    enlace_oficial: enlaceWeb.optional(),
  })
  .superRefine((producto, ctx) => {
    if (producto.tipo === 'servicio' && producto.es_comercial) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['es_comercial'],
        message: 'Solo un producto puede ser de una marca comercial',
      });
    }
    if (!producto.es_comercial && (producto.marca_modelo || producto.enlace_oficial)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['es_comercial'],
        message: 'La marca, el modelo y el enlace son solo para productos de marca comercial',
      });
    }
  });
export type ProductoEntrada = z.infer<typeof ProductoEntrada>;

/** Por ahora, cuántos productos o servicios admite un catálogo. */
export const PRODUCTOS_MAXIMOS = 50;

export const AltaNegocio = z.object({
  negocio: NegocioEntrada,
  productos: z
    .array(ProductoEntrada)
    .min(1, 'Agrega al menos un producto o servicio')
    .max(PRODUCTOS_MAXIMOS, `Por ahora el catálogo admite hasta ${PRODUCTOS_MAXIMOS} productos o servicios`),
  /** Qué modelos de Gemini escriben las fichas y generan las escenas (ver niveles.ts). */
  nivel_detalle: NivelDeDetalle.default(NIVEL_POR_DEFECTO),
});
export type AltaNegocio = z.infer<typeof AltaNegocio>;

/** HU01: JPG, PNG y HEIC de hasta 10 MB. */
export const FOTO_TAMANO_MAXIMO = 10 * 1024 * 1024;
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/heic', 'image/heif'];
const EXTENSIONES_FOTO = ['jpg', 'jpeg', 'png', 'heic', 'heif'];

export interface ArchivoFoto {
  name: string;
  type: string;
  size: number;
}

/** Devuelve el motivo del rechazo, o null si la foto se acepta. */
export function validarFoto(archivo: ArchivoFoto): string | null {
  const extension = archivo.name.split('.').pop()?.toLowerCase() ?? '';
  // Muchos navegadores entregan las fotos HEIC sin tipo, por eso también vale la extensión.
  const tipoValido = TIPOS_FOTO.includes(archivo.type.toLowerCase())
    || (archivo.type === '' && EXTENSIONES_FOTO.includes(extension));
  if (!tipoValido) return `${archivo.name}: solo se aceptan fotos JPG, PNG o HEIC`;
  if (archivo.size > FOTO_TAMANO_MAXIMO) return `${archivo.name}: pesa más de 10 MB`;
  if (archivo.size === 0) return `${archivo.name}: el archivo está vacío`;
  return null;
}

// ---------------------------------------------------------------------------
// HU02: la marca que propone el Estratega
// ---------------------------------------------------------------------------

export const ROLES_DE_COLOR = ['primario', 'secundario', 'acento', 'fondo', 'texto', 'apoyo'] as const;
export type RolDeColor = (typeof ROLES_DE_COLOR)[number];

export const ColorDeMarca = z.object({
  hex: colorHex,
  rol: z.enum(ROLES_DE_COLOR),
  nombre: z.string().trim().min(1).max(40),
});
export type ColorDeMarca = z.infer<typeof ColorDeMarca>;

const tipografia = z.enum(TIPOGRAFIAS_DISPONIBLES, {
  errorMap: () => ({ message: `Tipografía fuera de la lista: ${TIPOGRAFIAS_DISPONIBLES.join(', ')}` }),
});

export const PropuestaMarca = z
  .object({
    paleta: z
      .array(ColorDeMarca)
      .min(4, 'La paleta necesita al menos 4 colores')
      .max(6, 'La paleta admite hasta 6 colores'),
    tipografias: z.object({ titulos: tipografia, cuerpo: tipografia }),
    tono_voz: z.string().trim().min(10).max(400),
    estilo: z.string().trim().min(3).max(200),
    justificacion: z.string().trim().min(10).max(800),
    /** Cómo se presentan las fichas y la página según el rubro. Las marcas anteriores no la tienen. */
    presentacion: Presentacion.nullish(),
  })
  .superRefine((marca, ctx) => {
    for (const rol of ['fondo', 'texto', 'primario'] as const) {
      const cantidad = marca.paleta.filter((c) => c.rol === rol).length;
      if (cantidad !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paleta'],
          message: `La paleta necesita exactamente un color con rol "${rol}" (tiene ${cantidad})`,
        });
      }
    }
    if (marca.tipografias.titulos === marca.tipografias.cuerpo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tipografias'],
        message: 'Se esperan 2 tipografías distintas: una para títulos y otra para el cuerpo',
      });
    }
    const fondo = marca.paleta.find((c) => c.rol === 'fondo');
    const texto = marca.paleta.find((c) => c.rol === 'texto');
    if (fondo && texto) {
      const valor = contraste(texto.hex, fondo.hex);
      if (valor < CONTRASTE_MINIMO) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paleta'],
          message: `El texto (${texto.hex}) sobre el fondo (${fondo.hex}) tiene contraste ${valor.toFixed(2)} y se necesita al menos ${CONTRASTE_MINIMO}`,
        });
      }
    }
  });
export type PropuestaMarca = z.infer<typeof PropuestaMarca>;

/** Una marca guardada (fila de la tabla marcas). */
export interface Marca extends PropuestaMarca {
  id: string;
  negocio_id: string;
  version: number;
  estado: 'propuesta' | 'aprobada' | 'rechazada';
  feedback?: string | null;
  origen: 'agente' | 'manual';
  created_at: string;
}

export function colorPorRol(marca: Pick<PropuestaMarca, 'paleta'>, rol: RolDeColor): string | undefined {
  return marca.paleta.find((c) => c.rol === rol)?.hex;
}

/** Convierte los errores de zod en frases para mostrar o para pedirle al agente que corrija. */
export function describirErrores(error: z.ZodError): string[] {
  return error.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message));
}
