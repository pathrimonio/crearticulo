import { z } from 'zod';

/**
 * Estilos y formatos de las escenas con IA.
 *
 * El dueño no escribe comandos: la función elige sola el estilo de la foto
 * según dónde se va a usar (el catálogo, un post, un post vertical o una
 * historia), el rubro y si lo que vende cabe sobre un podio. Cada estilo es
 * una receta de fotografía publicitaria que se suma a la guía del rubro.
 *
 * El formato de salida se le pide al modelo (imageConfig.aspectRatio) en vez
 * de recortar después, así el producto no queda cortado.
 */

/** Dónde se va a usar la escena. Coincide con los formatos del editor de flyers. */
export const FORMATOS_DE_ESCENA = ['catalogo', 'post', 'ficha', 'historia'] as const;
export const FormatoDeEscena = z.enum(FORMATOS_DE_ESCENA);
export type FormatoDeEscena = z.infer<typeof FormatoDeEscena>;
export const FORMATO_DE_ESCENA_POR_DEFECTO: FormatoDeEscena = 'catalogo';

/** La proporción que se le pide a Gemini para cada formato. */
export const PROPORCION_DE_FORMATO: Record<FormatoDeEscena, '1:1' | '4:5' | '9:16'> = {
  catalogo: '1:1',
  post: '1:1',
  ficha: '4:5',
  historia: '9:16',
};

const NOMBRE_DE_FORMATO: Record<FormatoDeEscena, string> = {
  catalogo: 'cuadrada, para la ficha del catálogo',
  post: 'cuadrada, para un post de redes',
  ficha: 'vertical 4:5, para un post del feed',
  historia: 'vertical 9:16, para historias y estados',
};

export const ESTILOS_DE_ESCENA = ['ambiente', 'estudio', 'oferta', 'fondo_limpio'] as const;
export type EstiloDeEscena = (typeof ESTILOS_DE_ESCENA)[number];

/**
 * Los rubros donde lo que se vende no cabe sobre un podio: vehículos, lugares,
 * muebles o servicios. Ahí el estilo de estudio se cambia por un fondo limpio
 * del propio rubro.
 */
const RUBROS_SIN_PODIO = new Set(['transporte', 'turismo', 'hogar', 'automotriz', 'salud', 'legal', 'educacion']);

export interface DatosDelEstilo {
  formato: FormatoDeEscena;
  /** El id de la guía del rubro, si hay una. */
  rubro: string | null;
  tipo: 'producto' | 'servicio';
  /** Cuántas escenas tiene ya el producto: en el catálogo alterna el estilo. */
  anteriores: number;
}

/** Si lo que se vende se puede mostrar sobre un podio de estudio. */
export function cabeEnPodio(rubro: string | null, tipo: 'producto' | 'servicio'): boolean {
  return tipo === 'producto' && !(rubro && RUBROS_SIN_PODIO.has(rubro));
}

/**
 * El estilo que corresponde a cada pieza, sin que el dueño elija nada:
 * - historia: fondo limpio con arriba y abajo libres para el texto.
 * - post: foto de oferta, con un lado libre para el precio o la promoción.
 * - post vertical: póster de estudio con el tercio de arriba libre para el
 *   título (fondo limpio si no cabe en un podio).
 * - catálogo: alterna el ambiente del rubro y el estudio, para que las tres
 *   escenas de un producto no salgan iguales.
 */
export function elegirEstilo(datos: DatosDelEstilo): EstiloDeEscena {
  const podio = cabeEnPodio(datos.rubro, datos.tipo);
  switch (datos.formato) {
    case 'historia':
      return 'fondo_limpio';
    case 'post':
      return 'oferta';
    case 'ficha':
      return podio ? 'estudio' : 'fondo_limpio';
    case 'catalogo':
      return datos.anteriores % 3 === 1 && podio ? 'estudio' : 'ambiente';
  }
}

/** Dónde queda el espacio libre para el texto, según el formato. */
function espacioLibre(formato: FormatoDeEscena, estilo: EstiloDeEscena): string | null {
  if (estilo === 'ambiente' || formato === 'catalogo') return null;
  if (formato === 'historia') {
    return 'Deja libres de objetos la franja de arriba (cerca del 15 % del alto) y la de abajo (cerca del 20 %), porque ahí van el título, el precio y el botón; el producto va en el centro.';
  }
  if (estilo === 'oferta') {
    return 'Pon el producto hacia un lado y deja el otro lado y la parte de arriba con fondo liso y sin objetos, porque ahí va el texto de la oferta y el precio.';
  }
  return 'Deja el tercio de arriba con fondo liso y sin objetos, porque ahí va el título; el producto va en la mitad de abajo.';
}

/** Las instrucciones de fotografía de cada estilo. No eligen el ambiente: eso lo hace la guía del rubro o la idea del dueño. */
export function instruccionesDelEstilo(estilo: EstiloDeEscena, formato: FormatoDeEscena): string[] {
  const receta: Record<EstiloDeEscena, string> = {
    ambiente: 'Estilo: fotografía publicitaria del producto en su ambiente real, con el producto como protagonista.',
    estudio: 'Estilo: póster minimalista de estudio. El producto sobre un podio o pedestal mate y limpio, con sombras suaves, fondo liso de un color neutro o pastel de la marca, una luz de contorno sutil que lo separa del fondo y nada que distraiga. Calidad de campaña publicitaria, como con un lente de 85 mm y foco muy nítido en el producto.',
    oferta: 'Estilo: foto principal de una oferta. El producto grande y nítido, con luz de estudio dinámica y brillos limpios, sobre una superficie moderna con un reflejo suave y un fondo despejado con un degradado suave. Alto contraste y detalles nítidos, como un banner de tienda en línea.',
    fondo_limpio: 'Estilo: fondo publicitario limpio y moderno para un flyer, con luz de día suave y difusa, una composición ordenada y una paleta equilibrada. El producto se ve completo y nítido, sin objetos de más alrededor.',
  };
  const libre = espacioLibre(formato, estilo);
  return [
    `Formato: ${NOMBRE_DE_FORMATO[formato]}. Compón la foto para ese formato desde el principio, sin dejar bandas ni bordes.`,
    receta[estilo],
    ...(libre ? [`${libre} El espacio libre es parte del mismo fondo de la foto, de borde a borde: nunca un recuadro, una tarjeta ni una franja blanca.`] : []),
  ];
}
