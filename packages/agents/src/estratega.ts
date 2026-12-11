import { z } from 'zod';
import { ErrorDeAgente } from './errores.ts';
import { paletaConColores } from './colores.ts';
import {
  BrandingPrevio,
  describirErrores,
  NegocioEntrada,
  PropuestaMarca,
  ROLES_DE_COLOR,
  TIPOS_DE_OFERTA,
  type Marca,
  type ProductoEntrada,
  type TipoDeOferta,
} from './esquemas.ts';
import { DENSIDADES, ESQUINAS, ESTILO_DE_PRESENTACION, ESTILOS_DE_PRESENTACION } from './presentacion.ts';
import { TIPOGRAFIAS_DISPONIBLES } from './tipografias.ts';

/**
 * El modelo de lenguaje queda detrás de esta interfaz: en producción es la API
 * de Gemini (packages/agents/src/gemini.ts, vía supabase/functions/_shared/modelo.ts) y en pruebas y en la demo
 * son respuestas grabadas, para no gastar llamadas.
 */
/** Una imagen que se le muestra al modelo junto con el mensaje (en base64, sin el prefijo data:). */
export interface ImagenParaModelo {
  mime: string;
  base64: string;
}

export interface ClienteModelo {
  completar(peticion: { sistema: string; mensaje: string; maxTokens: number; imagenes?: ImagenParaModelo[] }): Promise<string>;
}

// ---------------------------------------------------------------------------
// Contrato de entrada (HU01 criterio 3, HU05)
// ---------------------------------------------------------------------------

export const VersionAnterior = z.object({
  version: z.number().int().positive(),
  resumen: z.string(),
  feedback: z.string().nullable().optional(),
  origen: z.enum(['agente', 'manual']).default('agente'),
});

export const EntradaEstratega = z.object({
  negocio: NegocioEntrada.pick({ nombre: true, frase: true, rubro: true, publico: true, moneda: true }),
  productos: z
    .array(z.object({ tipo: z.enum(TIPOS_DE_OFERTA).default('producto'), nombre: z.string(), precio: z.number().nullable().optional() }))
    .max(50),
  branding_previo: BrandingPrevio.optional(),
  versiones_anteriores: z.array(VersionAnterior).default([]),
});
export type EntradaEstratega = z.infer<typeof EntradaEstratega>;

export function resumirMarca(marca: Pick<Marca, 'paleta' | 'tipografias' | 'tono_voz' | 'estilo'> & Partial<Pick<Marca, 'presentacion'>>): string {
  const colores = marca.paleta.map((c) => `${c.rol} ${c.hex}`).join(', ');
  return `Colores: ${colores}. Tipografías: ${marca.tipografias.titulos} y ${marca.tipografias.cuerpo}. `
    + `Tono: ${marca.tono_voz}. Estilo: ${marca.estilo}.`
    + (marca.presentacion ? ` Presentación: ${marca.presentacion.estilo}, ${marca.presentacion.densidad}, esquinas ${marca.presentacion.esquinas}.` : '');
}

/**
 * Arma lo que recibe el Estratega a partir de lo que cargó el dueño y de las
 * versiones anteriores de la marca, con el comentario de cada rechazo.
 */
export function construirEntradaEstratega(
  negocio: NegocioEntrada,
  productos: (Pick<ProductoEntrada, 'nombre' | 'precio'> & { tipo?: TipoDeOferta | null })[],
  marcasAnteriores: (Pick<Marca, 'version' | 'paleta' | 'tipografias' | 'tono_voz' | 'estilo' | 'feedback' | 'origen'> & Partial<Pick<Marca, 'presentacion'>>)[] = [],
): EntradaEstratega {
  return EntradaEstratega.parse({
    negocio: {
      nombre: negocio.nombre,
      frase: negocio.frase,
      rubro: negocio.rubro,
      publico: negocio.publico,
      moneda: negocio.moneda,
    },
    productos: productos.map((p) => ({ tipo: p.tipo ?? 'producto', nombre: p.nombre, precio: p.precio ?? null })),
    branding_previo: negocio.branding_previo,
    versiones_anteriores: [...marcasAnteriores]
      .sort((a, b) => a.version - b.version)
      .map((m) => ({ version: m.version, resumen: resumirMarca(m), feedback: m.feedback ?? null, origen: m.origen })),
  });
}

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

export const SISTEMA_ESTRATEGA = `Eres el Estratega de marca de Crearticulo. Diseñas la identidad visual de pequeños negocios de Perú y Latinoamérica para su catálogo y sus redes sociales. Un negocio puede vender productos, servicios o ambos.

Respondes solo con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "paleta": [{ "hex": "#RRGGBB", "rol": "<rol>", "nombre": "<nombre corto del color en español>" }],
  "tipografias": { "titulos": "<tipografía>", "cuerpo": "<tipografía>" },
  "tono_voz": "<cómo habla la marca, en 1 o 2 frases>",
  "estilo": "<el estilo visual en pocas palabras>",
  "justificacion": "<por qué esta marca le sirve a este negocio y a su público, en 2 a 4 frases>",
  "presentacion": {
    "estilo": "<${ESTILOS_DE_PRESENTACION.join(' | ')}>",
    "densidad": "<${DENSIDADES.join(' | ')}>",
    "esquinas": "<${ESQUINAS.join(' | ')}>",
    "motivo": "<por qué esta presentación es la que se usa para vender en este rubro, en 1 frase>"
  }
}

Reglas:
- La paleta tiene de 4 a 6 colores. Roles posibles: ${ROLES_DE_COLOR.join(', ')}. Debe haber exactamente un "primario", un "fondo" y un "texto".
- El color "texto" sobre el color "fondo" debe tener un contraste de al menos 4.5 a 1 (WCAG AA).
- Las 2 tipografías son distintas y salen solo de esta lista: ${TIPOGRAFIAS_DISPONIBLES.join(', ')}.
- Si el negocio trae branding previo (colores, tipografías o notas), respétalo: conserva sus colores como base y ajusta solo lo necesario para que se lea bien.
- Si hay versiones anteriores con comentarios del dueño, la nueva versión debe atender cada comentario de forma visible y no repetir lo que rechazó.
- Cada elemento de "productos" dice si es un producto o un servicio (campo "tipo"). Si el negocio vende sobre todo servicios, la marca debe transmitir la experiencia y la confianza en quien atiende, no solo el objeto.
- "presentacion" es cómo se muestran las fichas de productos y servicios y la página del negocio. Elígela por el rubro y por cómo se hace marketing en él, no por gusto propio. Opciones:
${ESTILOS_DE_PRESENTACION.map((e) => `  - "${e}" (${ESTILO_DE_PRESENTACION[e].nombre}): ${ESTILO_DE_PRESENTACION[e].descripcion} Suele servir para: ${ESTILO_DE_PRESENTACION[e].rubros}.`).join('\n')}
  "densidad": aireada (mucho espacio, pocas palabras), equilibrada, o compacta (mucha información por ficha). "esquinas": rectas (serio, técnico), suaves, o redondas (amable, cercano). Si el dueño pidió cambios sobre el aspecto, ajusta también la presentación.
- Escribe en español neutro, cálido y claro. No inventes datos del negocio.`;

export function mensajeEstratega(entrada: EntradaEstratega): string {
  const partes = [
    'Datos del negocio y lo que vende (productos o servicios):',
    JSON.stringify({ negocio: entrada.negocio, productos: entrada.productos }, null, 2),
  ];
  if (entrada.branding_previo) {
    partes.push('Branding previo que el dueño ya usa y quiere conservar:', JSON.stringify(entrada.branding_previo, null, 2));
  }
  const rechazadas = entrada.versiones_anteriores.filter((v) => v.feedback);
  if (entrada.versiones_anteriores.length > 0) {
    partes.push('Versiones anteriores de la marca:');
    for (const v of entrada.versiones_anteriores) {
      partes.push(`- Versión ${v.version}${v.origen === 'manual' ? ' (editada a mano por el dueño)' : ''}: ${v.resumen}`
        + (v.feedback ? `\n  Comentario del dueño al rechazarla: "${v.feedback}"` : ''));
    }
  }
  if (rechazadas.length > 0) {
    const ultimo = rechazadas[rechazadas.length - 1]!;
    partes.push(`Propón una versión nueva que atienda sobre todo el último comentario: "${ultimo.feedback}".`);
  } else {
    partes.push('Propón la primera versión de la marca.');
  }
  return partes.join('\n\n');
}

// ---------------------------------------------------------------------------
// Ejecución
// ---------------------------------------------------------------------------

/** Saca el objeto JSON de la respuesta, aunque venga entre ``` o con texto alrededor. */
export function extraerJson(texto: string): unknown {
  const sinCercas = texto.replace(/```(?:json)?/gi, '').trim();
  const inicio = sinCercas.indexOf('{');
  const fin = sinCercas.lastIndexOf('}');
  if (inicio === -1 || fin <= inicio) {
    throw new ErrorDeAgente('respuesta_invalida', 'La respuesta no trae un objeto JSON', texto.slice(0, 500));
  }
  try {
    return JSON.parse(sinCercas.slice(inicio, fin + 1));
  } catch (error) {
    throw new ErrorDeAgente('respuesta_invalida', 'El JSON de la respuesta no se puede leer', String(error));
  }
}

export interface ResultadoEstratega {
  propuesta: PropuestaMarca;
  /** Cuántas llamadas al modelo hicieron falta (1, o 2 si hubo que corregir). */
  llamadas: number;
}

/**
 * Pide una marca al modelo y la valida contra el esquema. Si la respuesta no
 * cumple, le pide una corrección una sola vez, diciéndole qué falló. Si
 * tampoco cumple, falla y el coordinador decide si reintenta el paso.
 */
/**
 * La primera propuesta lleva los colores que trajo el dueño (los de su logo
 * o los que escribió) en sus usos principales, aunque el modelo los haya
 * movido o cambiado. Las versiones que siguen atienden sus comentarios.
 */
function conLosColoresDelDueno(propuesta: PropuestaMarca, entrada: EntradaEstratega): PropuestaMarca {
  const colores = entrada.branding_previo?.colores ?? [];
  if (entrada.versiones_anteriores.length > 0 || colores.length === 0) return propuesta;
  const conColores = paletaConColores(propuesta, colores);
  return PropuestaMarca.safeParse(conColores).success ? conColores : propuesta;
}

export async function proponerMarca(entradaSinValidar: unknown, cliente: ClienteModelo): Promise<ResultadoEstratega> {
  const lectura = EntradaEstratega.safeParse(entradaSinValidar);
  if (!lectura.success) {
    throw new ErrorDeAgente('entrada_invalida', 'La entrada del Estratega no es válida', describirErrores(lectura.error));
  }
  const entrada = lectura.data;
  const mensaje = mensajeEstratega(entrada);

  let ultimoError: string[] = [];
  for (let llamada = 1; llamada <= 2; llamada += 1) {
    const texto = await cliente.completar({
      sistema: SISTEMA_ESTRATEGA,
      mensaje: llamada === 1
        ? mensaje
        : `${mensaje}\n\nTu respuesta anterior no cumplió estas reglas:\n- ${ultimoError.join('\n- ')}\nResponde de nuevo solo con el JSON corregido.`,
      maxTokens: 1500,
    });
    let datos: unknown;
    try {
      datos = extraerJson(texto);
    } catch (error) {
      ultimoError = [(error as Error).message];
      continue;
    }
    const resultado = PropuestaMarca.safeParse(datos);
    if (resultado.success && resultado.data.presentacion) {
      return { propuesta: conLosColoresDelDueno(resultado.data, entrada), llamadas: llamada };
    }
    ultimoError = resultado.success
      ? [`Falta "presentacion": elige el estilo (${ESTILOS_DE_PRESENTACION.join(', ')}), la densidad, las esquinas y el motivo`]
      : describirErrores(resultado.error);
  }
  throw new ErrorDeAgente('respuesta_invalida', 'El Estratega no devolvió una marca válida', ultimoError);
}
