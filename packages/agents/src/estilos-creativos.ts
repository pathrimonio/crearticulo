import { z } from 'zod';

/**
 * Estilos de foto que el dueño elige con un toque, en vez de escribir lo que
 * imagina. Cada uno trae:
 * - nombre y descripcion: lo que ve el dueño, en palabras simples.
 * - ejemplo: cómo se vería con un producto de su rubro.
 * - receta: lo que se le pide al modelo de imagen. La foto del producto sigue
 *   siendo la referencia exacta: la receta cambia la escena, nunca el producto.
 *
 * Quedan fuera los estilos que cambian el producto en sí (de plastilina, de
 * papel, en piezas sueltas o en una cuadrícula de seis fotos) y los que juegan
 * con su tamaño real (gigante en la ciudad o en miniatura), porque chocan con
 * la regla de mostrarlo tal como es.
 */
export const ESTILOS_CREATIVOS = [
  'estudio',
  'en_uso',
  'desde_arriba',
  'ingredientes',
  'lujo',
  'cine',
  'frescura',
  'flotante',
  'detalle',
  'neon',
  'retro',
  'cliente',
] as const;
export const EstiloCreativo = z.enum(ESTILOS_CREATIVOS);
export type EstiloCreativo = z.infer<typeof EstiloCreativo>;

export interface DefinicionDeEstilo {
  id: EstiloCreativo;
  nombre: string;
  descripcion: string;
  /** Con {p} en lugar del nombre del producto. */
  ejemplo: string;
  /** Ejemplos propios de algunos rubros (por el id de la guía del rubro). */
  ejemplos?: Partial<Record<string, string>>;
  receta: string;
  /** Puede salir una persona en la foto. */
  conPersonas?: boolean;
  /** Solo tiene sentido con un objeto que se puede tocar, no con un servicio. */
  soloProductos?: boolean;
}

export const DEFINICIONES_DE_ESTILO: Record<EstiloCreativo, DefinicionDeEstilo> = {
  estudio: {
    id: 'estudio',
    nombre: 'Foto de estudio',
    descripcion: 'Fondo liso y luz suave, como en una tienda en línea.',
    ejemplo: '{p} sobre un fondo liso de tu color, con una sombra suave.',
    receta: 'Foto de estudio profesional: el producto centrado sobre un fondo liso de un color de la marca, luz suave y pareja de tres puntos, una sombra limpia debajo y foco muy nítido. Nada más en la escena.',
    soloProductos: true,
  },
  en_uso: {
    id: 'en_uso',
    nombre: 'En la vida real',
    descripcion: 'Alguien lo usa o lo disfruta en un lugar de todos los días.',
    ejemplo: '{p} en uso, en una casa o en la calle, con luz natural.',
    ejemplos: {
      comida: '{p} en una mesa de casa, con alguien a punto de probar.',
      moda: 'Una persona luce {p} mientras camina por la ciudad.',
      belleza: '{p} en un tocador, mientras alguien se arregla.',
      tecnologia: '{p} sobre un escritorio de trabajo, en uso.',
    },
    receta: 'Foto de estilo de vida: el producto en uso en un lugar real y cotidiano donde lo usaría un cliente, con luz natural y una escena creíble. Si aparece una persona, que sea adulta, natural y que no tape el producto.',
    conPersonas: true,
  },
  desde_arriba: {
    id: 'desde_arriba',
    nombre: 'Vista desde arriba',
    descripcion: 'Visto desde arriba, con sus accesorios bien ordenados alrededor.',
    ejemplo: 'Desde arriba: {p} con sus accesorios ordenados alrededor.',
    ejemplos: {
      comida: 'Desde arriba: {p} en la mesa, con cubiertos y una servilleta.',
      moda: 'Desde arriba: {p} con accesorios que combinan.',
      belleza: 'Desde arriba: {p} con pétalos y una toalla doblada.',
    },
    receta: 'Foto cenital, tomada justo desde arriba: el producto sobre una superficie que combine con la marca, con pocos accesorios relacionados ordenados con espacio entre ellos, luz suave y una composición limpia.',
    soloProductos: true,
  },
  ingredientes: {
    id: 'ingredientes',
    nombre: 'Con sus ingredientes',
    descripcion: 'Rodeado de lo que lleva por dentro: ingredientes o materiales.',
    ejemplo: '{p} con los materiales de los que está hecho alrededor.',
    ejemplos: {
      comida: '{p} con sus ingredientes frescos alrededor.',
      belleza: '{p} junto a las flores, frutas o aceites que lleva.',
      moda: '{p} junto a rollos de la tela y los hilos con que se hizo.',
    },
    receta: 'Foto publicitaria con los ingredientes o materiales reales del producto alrededor, frescos y bien elegidos, que cuentan de qué está hecho. Luz de estudio cálida y el producto al frente como protagonista.',
    soloProductos: true,
  },
  lujo: {
    id: 'lujo',
    nombre: 'Acabado de lujo',
    descripcion: 'Elegante, con materiales finos y sombras profundas.',
    ejemplo: '{p} sobre mármol o terciopelo, con luz lateral suave.',
    receta: 'Foto de lujo: el producto sobre materiales finos que van con la marca, como mármol, terciopelo o madera oscura, con luz lateral suave, sombras profundas y una composición sobria y elegante.',
  },
  cine: {
    id: 'cine',
    nombre: 'Como de película',
    descripcion: 'Luz dramática y fondo desenfocado: el producto es el protagonista.',
    ejemplo: '{p} como protagonista de una escena de cine, con luz dramática.',
    receta: 'Foto cinematográfica: iluminación dramática con contraste, poca profundidad de campo, fondo desenfocado y una atmósfera que impacta, con el producto como protagonista de la escena.',
  },
  frescura: {
    id: 'frescura',
    nombre: 'Frescura con agua',
    descripcion: 'Gotas y salpicaduras de agua congeladas en el aire.',
    ejemplo: '{p} con una salpicadura de agua y gotas en el aire.',
    receta: 'Foto publicitaria con una salpicadura de agua alrededor del producto, gotas congeladas en el aire, luz brillante y el producto bien visible y seco donde lleva etiquetas.',
    soloProductos: true,
  },
  flotante: {
    id: 'flotante',
    nombre: 'Flotando',
    descripcion: 'El producto y sus accesorios suspendidos en el aire.',
    ejemplo: '{p} flotando junto a sus accesorios, con sombras suaves.',
    receta: 'Foto dinámica: el producto flota en el aire junto a pocos accesorios o ingredientes reales, con luz de estudio y sombras coherentes en el suelo.',
    soloProductos: true,
  },
  detalle: {
    id: 'detalle',
    nombre: 'Detalle de cerca',
    descripcion: 'Muy de cerca, para que se vea la textura y la calidad.',
    ejemplo: 'Un acercamiento a {p} que muestra su textura.',
    receta: 'Foto macro de detalle: muy cerca del producto, con la textura y el acabado bien nítidos y el resto suavemente desenfocado. Que se reconozca cuál es el producto.',
  },
  neon: {
    id: 'neon',
    nombre: 'Luces de neón',
    descripcion: 'Ambiente nocturno con luces de colores, moderno y llamativo.',
    ejemplo: '{p} en un ambiente oscuro con luces de neón de tus colores.',
    receta: 'Foto nocturna con luces de neón en los colores de la marca, fondo oscuro, reflejos de color sobre las superficies y el producto bien iluminado y nítido.',
  },
  retro: {
    id: 'retro',
    nombre: 'Publicidad de antes',
    descripcion: 'Colores y luz de un aviso de los años 70 u 80.',
    ejemplo: '{p} en un aviso con colores de los años 70.',
    receta: 'Foto con estética de publicidad retro de los años 70 u 80: colores cálidos y saturados, grano suave de película y una escena de época, con el producto tal como es hoy.',
  },
  cliente: {
    id: 'cliente',
    nombre: 'Lo muestra un cliente',
    descripcion: 'Una selfie natural de alguien con el producto, como en redes.',
    ejemplo: 'Una selfie de alguien sonriendo con {p} en la mano.',
    receta: 'Selfie natural tomada con celular: una persona adulta sostiene el producto en un lugar cotidiano, con luz natural y piel realista. El producto se ve completo, de frente y sin taparse.',
    conPersonas: true,
    soloProductos: true,
  },
};

/** Los estilos que mejor le van a cada rubro (por el id de la guía del rubro), en orden. */
const RECOMENDADOS_POR_RUBRO: Record<string, EstiloCreativo[]> = {
  comida: ['ingredientes', 'desde_arriba', 'en_uso', 'detalle'],
  moda: ['en_uso', 'estudio', 'cliente', 'desde_arriba'],
  belleza: ['ingredientes', 'lujo', 'frescura', 'estudio'],
  tecnologia: ['estudio', 'neon', 'en_uso', 'flotante'],
  construccion: ['estudio', 'en_uso', 'detalle', 'cine'],
  salud: ['estudio', 'en_uso', 'detalle', 'lujo'],
  legal: ['en_uso', 'cine', 'lujo', 'retro'],
  mascotas: ['en_uso', 'cliente', 'estudio', 'desde_arriba'],
  hogar: ['en_uso', 'lujo', 'detalle', 'estudio'],
  turismo: ['en_uso', 'cine', 'retro', 'cliente'],
  automotriz: ['cine', 'estudio', 'neon', 'detalle'],
  educacion: ['en_uso', 'cine', 'retro', 'estudio'],
  transporte: ['cine', 'en_uso', 'retro', 'neon'],
};
const RECOMENDADOS_GENERALES: EstiloCreativo[] = ['estudio', 'en_uso', 'desde_arriba', 'lujo'];

export interface EstilosParaElegir {
  /** Los que mejor le van al rubro, para mostrar primero. */
  recomendados: DefinicionDeEstilo[];
  /** Los demás que sirven para lo que vende. */
  otros: DefinicionDeEstilo[];
}

/** Los estilos que se le ofrecen al dueño: primero los de su rubro y después el resto. */
export function estilosParaElegir(rubro: string | null, tipo: 'producto' | 'servicio'): EstilosParaElegir {
  const sirve = (id: EstiloCreativo) => tipo === 'producto' || !DEFINICIONES_DE_ESTILO[id].soloProductos;
  const recomendados = (rubro ? RECOMENDADOS_POR_RUBRO[rubro] ?? RECOMENDADOS_GENERALES : RECOMENDADOS_GENERALES).filter(sirve);
  const otros = ESTILOS_CREATIVOS.filter((id) => sirve(id) && !recomendados.includes(id));
  return {
    recomendados: recomendados.map((id) => DEFINICIONES_DE_ESTILO[id]),
    otros: otros.map((id) => DEFINICIONES_DE_ESTILO[id]),
  };
}

/** Cómo se vería ese estilo con este producto, para el texto de la tarjeta. */
export function ejemploDelEstilo(id: EstiloCreativo, rubro: string | null, producto: string): string {
  const definicion = DEFINICIONES_DE_ESTILO[id];
  const plantilla = (rubro ? definicion.ejemplos?.[rubro] : undefined) ?? definicion.ejemplo;
  const nombre = producto.trim() || 'Tu producto';
  const texto = plantilla.replace('{p}', nombre);
  return texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1);
}

/** Las líneas que se le suman al pedido del modelo de imagen cuando el dueño eligió un estilo. */
export function instruccionesDelEstiloCreativo(id: EstiloCreativo): string {
  const { nombre, receta } = DEFINICIONES_DE_ESTILO[id];
  return `El dueño eligió el estilo "${nombre}". ${receta} Este estilo manda sobre el ambiente habitual del rubro, pero el producto sigue idéntico al de la foto.`;
}
