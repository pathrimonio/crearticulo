import { z } from 'zod';
import { NivelDeDetalle, TOPE_DE_ESCENAS } from './niveles.ts';
import {
  elegirEstilo,
  FORMATO_DE_ESCENA_POR_DEFECTO,
  FormatoDeEscena,
  instruccionesDelEstilo,
  PROPORCION_DE_FORMATO,
  type EstiloDeEscena,
} from './estilos-de-escena.ts';
import { lineasDelEstiloFotografico, type EstiloFotografico } from './fotografia.ts';
import { DEFINICIONES_DE_ESTILO, EstiloCreativo, instruccionesDelEstiloCreativo } from './estilos-creativos.ts';

export * from './estilos-de-escena.ts';
export * from './estilos-creativos.ts';

/**
 * Escenas con IA: el producto del dueño puesto en un ambiente de su marca y
 * su rubro, generado por un modelo de imagen de Gemini a partir de su foto.
 * El producto no se inventa ni se cambia: la foto es la referencia.
 */
export const IDEA_MAXIMA = 300;

export const PedidoDeEscena = z.object({
  negocio_id: z.string().uuid(),
  producto_id: z.string().uuid(),
  /** Lo que el dueño quiere ver, si lo escribe. */
  idea: z.string().trim().max(IDEA_MAXIMA, `La idea admite hasta ${IDEA_MAXIMA} caracteres`).optional(),
  /** El nivel que eligió al generar; sin dato, el último que usó el negocio. */
  nivel: NivelDeDetalle.optional(),
  /** Dónde se va a usar: elige la proporción y el estilo. Sin dato, el catálogo (cuadrada). */
  formato: FormatoDeEscena.optional(),
  /** El estilo de foto que el dueño eligió con un toque, en vez de escribirlo. */
  estilo_creativo: EstiloCreativo.optional(),
});
export type PedidoDeEscena = z.infer<typeof PedidoDeEscena>;

export const EscenaGuardada = z.object({
  id: z.string(),
  producto_id: z.string(),
  estado: z.enum(['generando', 'lista', 'fallida']),
  ruta: z.string().nullable(),
  idea: z.string().nullable(),
  nivel: NivelDeDetalle,
  modelo: z.string(),
  costo_usd: z.coerce.number(),
  /** La revisión de fidelidad: true si el producto se ve igual, false si cambió, null si no se revisó. */
  fiel: z.boolean().nullish(),
  /** Qué revisar antes de usarla, cuando el producto cambió. */
  aviso: z.string().nullish(),
  /** Dónde se pensó usar; las escenas de antes son del catálogo. */
  formato: FormatoDeEscena.nullish().transform((f) => f ?? FORMATO_DE_ESCENA_POR_DEFECTO),
  error: z.string().nullable().optional(),
  created_at: z.string(),
});
export type EscenaGuardada = z.infer<typeof EscenaGuardada>;

/** Las escenas que todavía cuentan para el tope: las que no fallaron. */
export function escenasQueCuentan(escenas: Pick<EscenaGuardada, 'estado'>[]): number {
  return escenas.filter((e) => e.estado !== 'fallida').length;
}

export function quedanEscenas(escenas: Pick<EscenaGuardada, 'estado'>[]): number {
  return Math.max(0, TOPE_DE_ESCENAS - escenasQueCuentan(escenas));
}

/**
 * Cómo anuncian sus productos y servicios las empresas de cada rubro: la guía
 * de estilo de la escena. Sale de las piezas publicitarias más comunes de
 * empresas del mismo rubro (sitios, redes y catálogos). Cada guía trae:
 * - claves: palabras del rubro o del nombre que la eligen.
 * - estilo: cómo se ven esas piezas.
 * - escenarios: tres fondos posibles, uno por escena, para que no salgan iguales.
 * - simbolos: objetos que solo tienen sentido en ese rubro. Sirven para decirle
 *   al modelo, en cualquier otro rubro, qué no debe meter.
 */
export interface GuiaDeRubro {
  id: string;
  claves: readonly string[];
  estilo: string;
  escenarios: readonly [string, string, string];
  simbolos: string;
}

export const GUIAS_DE_RUBRO: readonly GuiaDeRubro[] = [
  {
    id: 'transporte',
    claves: ['transporte', 'transportes', 'carga', 'logistica', 'flete', 'mudanza', 'courier', 'envio', 'encomienda', 'camion', 'bus', 'pasajeros', 'traslado', 'distribucion', 'cisterna'],
    estilo: 'como las piezas de las empresas de transporte de carga y pasajeros: el vehículo a tamaño real en la carretera o en la ruta, visto en tres cuartos y con sensación de movimiento, cielo amplio y limpio, y los paisajes o lugares reconocibles de las ciudades que conecta el servicio. Transmite puntualidad, seguridad y alcance',
    escenarios: [
      'en una carretera abierta que conecta las ciudades del servicio, con el paisaje real de la ruta al fondo y luz de día',
      'llegando a la ciudad de destino, con un lugar reconocible de esa ciudad al fondo y la pista limpia en primer plano',
      'en un patio de carga o terminal ordenado, listo para salir, con cielo despejado',
    ],
    simbolos: 'herramientas de taller, cajas de regalo',
  },
  {
    id: 'comida',
    claves: ['comida', 'restaurante', 'pasteleria', 'reposteria', 'panaderia', 'cafe', 'cafeteria', 'postre', 'torta', 'cocina', 'menu', 'bebida', 'jugo', 'heladeria', 'chocolate', 'catering', 'polleria', 'cevicheria'],
    estilo: 'como las fotos de producto de restaurantes, pastelerías y cafeterías: el plato o el producto cerca, apetitoso y bien iluminado, sobre una superficie de mesa o de cocina, con pocos ingredientes de apoyo que forman parte de la receta',
    escenarios: [
      'sobre una mesa o mostrador del local, con luz de ventana',
      'servido para un cliente, con el ambiente del local suave al fondo',
      'en composición de estudio con dos o tres ingredientes de la receta alrededor',
    ],
    simbolos: 'utensilios de cocina, ingredientes',
  },
  {
    id: 'moda',
    claves: ['moda', 'ropa', 'calzado', 'zapatos', 'zapatillas', 'boutique', 'textil', 'polos', 'vestidos', 'accesorios', 'joyeria', 'bisuteria', 'carteras'],
    estilo: 'como las campañas de tiendas de moda: el producto como protagonista en un fondo limpio o urbano, colores de temporada, luz de estudio suave o luz de calle elegante',
    escenarios: [
      'sobre un fondo liso de estudio con una sombra suave',
      'en un ambiente urbano o de tienda con estilo, desenfocado',
      'en una composición de estudio con una o dos prendas o accesorios que combinan',
    ],
    simbolos: 'percheros, maniquíes',
  },
  {
    id: 'belleza',
    claves: ['belleza', 'estetica', 'peluqueria', 'barberia', 'spa', 'unas', 'manicure', 'cosmetica', 'maquillaje', 'skincare', 'cuidado personal'],
    estilo: 'como las piezas de salones de belleza y marcas de cosmética: superficies limpias, tonos suaves, luz difusa y sensación de cuidado',
    escenarios: [
      'sobre un tocador o una repisa limpia del salón',
      'en el salón, con el espacio de atención suave al fondo',
      'en composición de estudio con elementos frescos como hojas o toallas dobladas',
    ],
    simbolos: 'brochas de maquillaje, secadoras de cabello',
  },
  {
    id: 'tecnologia',
    claves: ['tecnologia', 'celulares', 'electronica', 'computadoras', 'laptops', 'gamer', 'accesorios tecnologicos', 'audio', 'informatica', 'reparacion de celulares'],
    estilo: 'como los anuncios de tiendas de tecnología: el equipo limpio y nítido, reflejos controlados, fondos oscuros o de un color con luces de acento',
    escenarios: [
      'sobre una superficie lisa con un reflejo suave y fondo de un color de la marca',
      'en un escritorio moderno y ordenado, en uso',
      'en composición de estudio con luces de acento detrás',
    ],
    simbolos: 'cables, teclados',
  },
  {
    id: 'construccion',
    claves: ['ferreteria', 'construccion', 'materiales', 'herramientas', 'maquinaria', 'obra', 'cemento', 'electricidad', 'gasfiteria', 'pintura', 'acabados'],
    estilo: 'como los catálogos de ferreterías y empresas de construcción: el producto robusto y claro, en obra o en un taller ordenado, con luz de día',
    escenarios: [
      'en un taller o almacén ordenado',
      'en una obra limpia, en uso, con el entorno real al fondo',
      'en composición de estudio sobre una superficie de madera o concreto',
    ],
    simbolos: 'cascos de obra, martillos',
  },
  {
    id: 'salud',
    claves: ['salud', 'clinica', 'dental', 'odontologia', 'consultorio', 'medico', 'farmacia', 'botica', 'laboratorio', 'fisioterapia', 'optica', 'psicologia', 'nutricion'],
    estilo: 'como las piezas de clínicas y consultorios: espacios limpios y luminosos, tonos claros, sensación de confianza y cuidado',
    escenarios: [
      'en un consultorio limpio y luminoso',
      'en la recepción o sala de espera, ordenada',
      'en composición de estudio sobre un fondo claro',
    ],
    simbolos: 'estetoscopios, instrumental médico',
  },
  {
    id: 'legal',
    claves: ['abogado', 'abogados', 'legal', 'juridico', 'notaria', 'estudio juridico', 'contable', 'contabilidad', 'asesoria tributaria', 'tributario'],
    estilo: 'como las piezas de estudios de abogados y contadores: oficina sobria, tonos profundos, orden y seriedad',
    escenarios: [
      'en una oficina sobria y ordenada',
      'en una sala de reuniones con luz natural',
      'en composición de estudio sobre un escritorio de madera',
    ],
    simbolos: 'balanzas de la justicia, libros de leyes, tinteros y plumas, mazos de juez',
  },
  {
    id: 'mascotas',
    claves: ['mascotas', 'veterinaria', 'pet', 'perros', 'gatos', 'grooming', 'petshop'],
    estilo: 'como las piezas de tiendas de mascotas y veterinarias: colores alegres, ambiente de casa y sensación de cariño',
    escenarios: [
      'en una sala de casa luminosa',
      'en un parque o jardín con luz de día',
      'en composición de estudio con fondo de color',
    ],
    simbolos: 'juguetes de mascota, comederos',
  },
  {
    id: 'hogar',
    claves: ['muebles', 'hogar', 'decoracion', 'carpinteria', 'colchones', 'cortinas', 'iluminacion', 'menaje'],
    estilo: 'como los catálogos de muebles y decoración: el producto a tamaño real dentro de un ambiente de casa armonioso y bien iluminado',
    escenarios: [
      'dentro de una sala o dormitorio armonioso, a tamaño real',
      'en un espacio luminoso con plantas y luz de ventana',
      'en composición de estudio sobre un fondo de color neutro',
    ],
    simbolos: 'cojines, lámparas',
  },
  {
    id: 'turismo',
    claves: ['turismo', 'viajes', 'tours', 'agencia de viajes', 'hotel', 'hospedaje', 'hostal', 'excursiones'],
    estilo: 'como las piezas de agencias de turismo y hoteles: el destino como protagonista, paisajes reales y luminosos, sensación de aventura o descanso',
    escenarios: [
      'en el destino, con su paisaje o monumento más reconocible al fondo',
      'en un mirador o camino del recorrido, con luz de tarde',
      'en el hospedaje, con la vista del lugar al fondo',
    ],
    simbolos: 'maletas de viaje, mapas',
  },
  {
    id: 'automotriz',
    claves: ['automotriz', 'taller mecanico', 'repuestos', 'autopartes', 'llantas', 'lubricentro', 'lavado de autos', 'concesionario'],
    estilo: 'como las piezas de talleres y tiendas de autopartes: el producto o el auto nítido, con brillo, en un taller limpio o en la pista',
    escenarios: [
      'en un taller limpio y ordenado',
      'montado o en uso en un auto, en la pista',
      'en composición de estudio con fondo oscuro y luz de acento',
    ],
    simbolos: 'llaves de mecánico, neumáticos',
  },
  {
    id: 'educacion',
    claves: ['educacion', 'clases', 'academia', 'colegio', 'cursos', 'talleres', 'idiomas', 'tutoria', 'escuela'],
    estilo: 'como las piezas de academias e institutos: ambientes de estudio luminosos, colores vivos y sensación de logro',
    escenarios: [
      'en un aula o espacio de estudio luminoso',
      'en un escritorio de estudio ordenado',
      'en composición de estudio con fondo de color',
    ],
    simbolos: 'pizarras, útiles escolares',
  },
];

/** Para comparar palabras sin tildes ni mayúsculas. */
function normalizar(texto: string): string {
  return texto.toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** La guía que corresponde al rubro del negocio, o al nombre si el rubro no la decide. */
export function guiaDelRubro(rubro: string, nombre = ''): GuiaDeRubro | null {
  const coincide = (texto: string) => {
    const t = ` ${normalizar(texto).replace(/[^a-z0-9ñ]+/g, ' ')} `;
    return GUIAS_DE_RUBRO.find((g) => g.claves.some((c) => t.includes(` ${c} `)));
  };
  return coincide(rubro) ?? coincide(nombre) ?? null;
}

/** Fondos genéricos para un rubro sin guía: siempre del propio rubro, nunca de otro. */
const ESCENARIOS_GENERALES = [
  'en el lugar real donde trabaja este negocio o donde el cliente usa lo que vende',
  'en uso, en el entorno donde lo disfruta un cliente, con un ambiente cálido y real',
  'en una composición de estudio limpia, con un fondo de los colores de la marca',
] as const;

export interface DatosDeEscena {
  negocio: { nombre: string; rubro: string; frase?: string | null };
  marca: { estilo: string; paleta: { rol: string; hex: string }[] };
  producto: { nombre: string; tipo: 'producto' | 'servicio' };
  idea?: string | null;
  /** Cuántas escenas tiene ya el producto: elige el ambiente. */
  anteriores: number;
  /** El producto no tiene foto: la imagen sale solo del nombre. */
  sinReferencia?: boolean;
  /** Dónde se va a usar. Sin dato, el catálogo. */
  formato?: FormatoDeEscena;
  /** El estilo que fijó el director de fotografía para todo el catálogo. */
  estiloFotografico?: EstiloFotografico | null;
  /** Va otra escena aprobada del catálogo como referencia de estilo, después de la foto. */
  conReferenciaDeEstilo?: boolean;
  /** El estilo de foto que eligió el dueño. Cambia la escena, nunca el producto. */
  estiloCreativo?: EstiloCreativo | null;
}

/** Lo que se le pide a Gemini para una escena: el estilo elegido, la proporción y las instrucciones. */
export interface PlanDeEscena {
  estilo: EstiloDeEscena;
  formato: FormatoDeEscena;
  proporcion: (typeof PROPORCION_DE_FORMATO)[FormatoDeEscena];
  instrucciones: string;
}

export function planDeEscena(datos: DatosDeEscena): PlanDeEscena {
  const formato = datos.formato ?? FORMATO_DE_ESCENA_POR_DEFECTO;
  const guia = guiaDelRubro(datos.negocio.rubro, datos.producto.nombre);
  const estilo = elegirEstilo({ formato, rubro: guia?.id ?? null, tipo: datos.producto.tipo, anteriores: datos.anteriores });
  return { estilo, formato, proporcion: PROPORCION_DE_FORMATO[formato], instrucciones: instruccionesDeEscena(datos, estilo) };
}

/**
 * Las instrucciones para el modelo de imagen. La foto del producto va como
 * referencia junto a ellas. El estilo sale de dónde se va a usar (ver
 * planDeEscena); sin dato, el que le toca en el catálogo.
 */
export function instruccionesDeEscena(datos: DatosDeEscena, estiloElegido?: EstiloDeEscena): string {
  const formato = datos.formato ?? FORMATO_DE_ESCENA_POR_DEFECTO;
  const colores = datos.marca.paleta.map((c) => `${c.rol} ${c.hex}`).join(', ');
  const guia = guiaDelRubro(datos.negocio.rubro, datos.producto.nombre);
  const estilo = estiloElegido ?? elegirEstilo({ formato, rubro: guia?.id ?? null, tipo: datos.producto.tipo, anteriores: datos.anteriores });
  const escenarios = guia?.escenarios ?? ESCENARIOS_GENERALES;
  const ambiente = escenarios[datos.anteriores % escenarios.length];
  const idea = datos.idea?.trim();
  const ajenos = GUIAS_DE_RUBRO.filter((g) => g.id !== guia?.id).map((g) => g.simbolos).join(', ');
  const frase = datos.negocio.frase?.trim();
  const creativo = datos.estiloCreativo ? DEFINICIONES_DE_ESTILO[datos.estiloCreativo] : null;
  // Con un estilo elegido, la receta de ese estilo reemplaza la del formato; quedan el formato y el espacio para el texto.
  const lineasDelFormato = instruccionesDelEstilo(estilo, formato);
  const delEstilo = creativo ? [lineasDelFormato[0]!, instruccionesDelEstiloCreativo(creativo.id), ...lineasDelFormato.slice(2)] : lineasDelFormato;
  const fondoDelEstilo: Record<EstiloDeEscena, string> = {
    ambiente: `Ponlo ${ambiente}.`,
    estudio: 'El fondo es de estudio: liso, con el podio y sin ambiente alrededor.',
    oferta: 'El fondo es de estudio, despejado, sin un ambiente cargado detrás.',
    fondo_limpio: `El fondo es sencillo y propio del rubro${guia ? '' : ` ${datos.negocio.rubro}`}, suave y sin objetos de más.`,
  };
  return [
    `Crea una fotografía publicitaria realista de "${datos.producto.nombre}", de ${datos.negocio.nombre}, un negocio de ${datos.negocio.rubro}.${frase ? ` El negocio se presenta así: "${frase}".` : ''}`,
    datos.sinReferencia
      ? `No hay foto de este ${datos.producto.tipo}: muéstralo fiel y realista, como se ve en la vida real. Si el nombre trae una marca y un modelo, muéstralo como es ese modelo, sin inventar logos, letras ni detalles. Que se vea uno solo, completo y como protagonista.`
      : `Usa la ${datos.conReferenciaDeEstilo ? 'primera imagen adjunta' : 'imagen adjunta'} como referencia exacta del ${datos.producto.tipo}: mantén su forma, colores, proporciones, etiquetas y detalles tal como son. Es el mismo ${datos.producto.tipo}, fotografiado de nuevo: construye la escena alrededor de él. No lo cambies, no lo redibujes, no lo dupliques y no inventes otro.`,
    guia
      ? `Diséñala ${guia.estilo}.`
      : `Diséñala como anuncian este mismo producto o servicio las empresas más reconocidas del rubro ${datos.negocio.rubro}.`,
    ...delEstilo,
    datos.estiloFotografico ? lineasDelEstiloFotografico(datos.estiloFotografico, estilo === 'ambiente' || Boolean(idea) || Boolean(creativo)) : null,
    datos.conReferenciaDeEstilo
      ? `La ${datos.sinReferencia ? 'imagen adjunta' : 'segunda imagen adjunta'} es otra foto ya aprobada del mismo catálogo: copia su luz, sus tonos, su tipo de fondo y su encuadre para que las dos se vean de la misma serie. No copies su producto, sus objetos ni sus textos.`
      : null,
    idea
      ? `El dueño pide: ${idea}. Haz exactamente eso como fondo y ambiente, sin agregar otros objetos que no pidió.`
      : creativo ? null : fondoDelEstilo[estilo],
    'Si el nombre menciona ciudades, lugares o una ruta, muestra lugares reales y reconocibles de esos sitios.',
    'Respeta la escala real: si es un vehículo, un mueble o algo grande, muéstralo a tamaño real en su entorno, nunca como miniatura o maqueta sobre una mesa.',
    `Todo lo que aparezca debe ser propio de este rubro o de lo que pidió el dueño. No agregues objetos de otros rubros ni de otros negocios, por ejemplo: ${ajenos}. Ante la duda, arma un ambiente sencillo y propio del rubro.`,
    'Usa toda la imagen, de borde a borde: sin marcos, bordes, tarjetas, recuadros ni un fondo blanco alrededor del producto. Intégralo de verdad en el ambiente, con luz, sombras y reflejos coherentes, y con libertad creativa en el encuadre y la composición.',
    `El estilo de la marca es ${datos.marca.estilo}. Usa sus colores (${colores}) en el ambiente, la luz o los objetos de apoyo, de forma sutil.`,
    creativo
      ? `Producto nítido. Sin texto, letras, precios, marcas de agua ni logos agregados.${creativo.conPersonas ? ' Si aparece una persona, que sea adulta y se vea natural.' : ' Sin personas con la cara visible.'}`
      : estilo === 'ambiente'
      ? 'Luz natural y suave, buena nitidez en el producto, fondo con algo de desenfoque. Sin texto, letras, precios, marcas de agua ni logos agregados. Sin personas con la cara visible.'
      : 'Nitidez de estudio en el producto. Sin texto, letras, precios, marcas de agua ni logos agregados: el espacio para el texto queda vacío. Sin personas con la cara visible.',
  ].filter(Boolean).join('\n');
}
