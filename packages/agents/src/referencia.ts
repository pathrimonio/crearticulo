import { z } from 'zod';
import { extraerJson, type ClienteModelo, type ImagenParaModelo } from './estratega.ts';

/**
 * Referencia de flyer. El dueño sube un flyer que le gusta y un modelo de texto
 * con visión (la clave gratuita de Gemini) lo describe como una receta: dónde
 * va cada cosa, qué fondo y qué adornos usa, cómo resalta el precio y qué tipo
 * de letra tiene. No copia textos, logos, fotos ni marcas de la referencia:
 * con la receta, el editor arma un flyer por capas con los colores, las
 * fuentes y los datos del negocio.
 */

const Fraccion = z.number().min(0).max(1);

/** Una caja en fracciones del flyer: 0 es el borde de arriba o de la izquierda, 1 el de abajo o la derecha. */
export const CajaDeReferencia = z.object({
  x: Fraccion,
  y: Fraccion,
  ancho: z.number().min(0.02).max(1),
  alto: z.number().min(0.02).max(1),
});
export type CajaDeReferencia = z.infer<typeof CajaDeReferencia>;

export const PLANTILLAS_DE_REFERENCIA = ['vitrina', 'columna', 'banda', 'foto', 'limpio'] as const;
export const FIGURAS_DE_REFERENCIA = ['circulo', 'rectangulo', 'puntos', 'ondas', 'estallido', 'diagonal'] as const;

export const RecetaDeFlyer = z.object({
  /** La plantilla del editor que más se le parece. */
  plantilla: z.enum(PLANTILLAS_DE_REFERENCIA),
  fondo: z.object({
    tono: z.enum(['claro', 'oscuro', 'color']),
    estilo: z.enum(['solido', 'degradado', 'radial']),
  }),
  /** Dónde está cada parte en la referencia. Si una no aparece, se omite. */
  posiciones: z.object({
    titulo: CajaDeReferencia.optional(),
    precio: CajaDeReferencia.optional(),
    producto: CajaDeReferencia.optional(),
    logo: CajaDeReferencia.optional(),
    contacto: CajaDeReferencia.optional(),
  }).default({}),
  /** Los adornos que se ven, como máximo 6. */
  decoraciones: z.array(z.object({
    figura: z.enum(FIGURAS_DE_REFERENCIA),
    // Un adorno puede salirse del borde (un círculo cortado en una esquina).
    x: z.number().min(-0.5).max(1),
    y: z.number().min(-0.5).max(1),
    ancho: CajaDeReferencia.shape.ancho,
    alto: CajaDeReferencia.shape.alto,
  })).max(6).default([]),
  /** Cómo resalta el precio. */
  precio: z.enum(['pastilla', 'estallido', 'texto']).default('pastilla'),
  letras: z.object({
    titulo: z.enum(['condensada', 'gruesa', 'manuscrita', 'serif', 'redondeada']).default('gruesa'),
    mayusculas: z.boolean().default(true),
  }).default({ titulo: 'gruesa', mayusculas: true }),
  /** Una o dos frases en español: qué se tomó de la referencia. */
  descripcion: z.string().trim().min(1).max(240),
});
export type RecetaDeFlyer = z.infer<typeof RecetaDeFlyer>;

export const INSTRUCCIONES_DE_REFERENCIA = `Eres diseñador gráfico. Te paso la imagen de un flyer que le gusta a un pequeño negocio. Descríbelo como una receta para armar otro flyer con la misma composición, pero con la marca, los colores, las fuentes, el producto y los datos de ese negocio.

Reglas:
- No copies textos, logos, fotos, personajes ni marcas de la referencia. Solo describe la composición y el estilo.
- Las posiciones van en fracciones del flyer, de 0 a 1: x e y son la esquina de arriba a la izquierda de la caja. posiciones puede tener titulo, precio, producto, logo y contacto; omite las que no aparecen.
- plantilla: la más parecida. vitrina (producto al centro con el nombre arriba y el precio al costado), columna (datos a un lado y producto al otro), banda (producto a lo ancho y una franja de datos abajo), foto (una foto de fondo con los datos encima), limpio (fondo claro, marco fino, todo centrado).
- fondo.tono: claro, oscuro o color (un color intenso). fondo.estilo: solido, degradado o radial.
- decoraciones: solo las que se ven, como máximo 6. figura: circulo, rectangulo, puntos, ondas, estallido (estrella de oferta) o diagonal (franja inclinada).
- precio: pastilla (dentro de una forma redondeada), estallido (dentro de una estrella de oferta) o texto (sin forma).
- letras.titulo: condensada, gruesa, manuscrita, serif o redondeada.
- descripcion: una o dos frases cortas en español, para el dueño, sobre lo que tomaste de la referencia. Sin nombres de marcas.

Responde solo con un objeto JSON con las claves plantilla, fondo, posiciones, decoraciones, precio, letras y descripcion. Por ejemplo:
{"plantilla":"vitrina","fondo":{"tono":"oscuro","estilo":"radial"},"posiciones":{"titulo":{"x":0.08,"y":0.06,"ancho":0.84,"alto":0.12},"producto":{"x":0.15,"y":0.22,"ancho":0.7,"alto":0.5},"precio":{"x":0.62,"y":0.6,"ancho":0.3,"alto":0.14}},"decoraciones":[{"figura":"circulo","x":0.2,"y":0.24,"ancho":0.6,"alto":0.46}],"precio":"estallido","letras":{"titulo":"condensada","mayusculas":true},"descripcion":"Tomé el fondo oscuro, el producto al centro sobre un círculo y el precio en una estrella."}`;

export interface LecturaDeReferencia {
  receta: RecetaDeFlyer;
  llamadas: number;
}

/** Lee la referencia con el modelo. Si la respuesta no sirve, pide una vez más. */
export async function leerReferencia(cliente: ClienteModelo, imagen: ImagenParaModelo): Promise<LecturaDeReferencia> {
  let ultimo: unknown = null;
  for (let intento = 1; intento <= 2; intento++) {
    const texto = await cliente.completar({
      sistema: INSTRUCCIONES_DE_REFERENCIA,
      mensaje: intento === 1
        ? 'Este es el flyer de referencia. Devuelve la receta en JSON.'
        : 'Tu respuesta anterior no tenía el formato pedido. Devuelve solo el objeto JSON de la receta.',
      maxTokens: 1200,
      imagenes: [imagen],
    });
    try {
      const resultado = RecetaDeFlyer.safeParse(extraerJson(texto));
      if (resultado.success) return { receta: resultado.data, llamadas: intento };
      ultimo = resultado.error;
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`La lectura de la referencia no tuvo el formato esperado: ${String((ultimo as Error)?.message ?? ultimo).slice(0, 200)}`);
}

/** El pedido que llega del navegador. */
export const PedidoDeReferencia = z.object({
  negocio_id: z.string().uuid(),
  imagen: z.object({
    mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    /** La imagen en base64, ya achicada en el navegador. */
    base64: z.string().min(100).max(2_800_000),
  }),
});
export type PedidoDeReferencia = z.infer<typeof PedidoDeReferencia>;
