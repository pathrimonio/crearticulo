import type { EstiloDePresentacion } from '@crearticulo/agents';

/**
 * FIA-9: los diseños del catálogo en PDF. Cada uno junta una portada y un
 * modo de armar las páginas, y se pinta siempre con los colores y la letra de
 * la marca. Los cuatro primeros son las presentaciones que ya elige el
 * Estratega; los demás suman maneras distintas de mostrar los productos (una
 * carta con precios, tarjetas con una banda, bandas alternas, tarjetas
 * redondas). Los productos por página son un ajuste dentro de cada diseño.
 */

export const DISENOS_DE_CATALOGO = ['editorial', 'vitrina', 'tecnico', 'cercano', 'carta', 'mosaico', 'bandas', 'alegre', 'festivo'] as const;
export type IdDeDiseno = (typeof DISENOS_DE_CATALOGO)[number];

/** Cómo es la portada. */
export type PortadaDeDiseno = EstiloDePresentacion | 'letras' | 'corporativa' | 'entrelineas' | 'etiqueta' | 'festiva';
/** Cómo se arman las páginas de productos. */
export type PaginaDeDiseno = EstiloDePresentacion | 'lista' | 'tarjetas' | 'bandas' | 'redondas';
/** Cómo se abre cada sección. */
export type AperturaDeDiseno = EstiloDePresentacion | 'centrada' | 'banda';

export interface DisenoDeCatalogo {
  id: IdDeDiseno;
  /** El nombre corto que ve el dueño. */
  nombre: string;
  /** Una línea para alguien que no es diseñador. */
  detalle: string;
  portada: PortadaDeDiseno;
  pagina: PaginaDeDiseno;
  apertura: AperturaDeDiseno;
  /** Cuántos productos por página puede elegir el dueño en este diseño. */
  porPagina: readonly number[];
  /** Los que pone si el dueño no elige. */
  porOmision: number;
  /** Los rubros a los que mejor les queda. */
  pistas: RegExp;
}

export const DISENO: Record<IdDeDiseno, DisenoDeCatalogo> = {
  editorial: {
    id: 'editorial', nombre: 'Revista', detalle: 'Fotos grandes y el nombre en grande, como una revista.',
    portada: 'editorial', pagina: 'editorial', apertura: 'editorial', porPagina: [2, 3], porOmision: 2,
    pistas: /moda|boutique|belleza|est[eé]tica|joy|decoraci|autor|gourmet|chocolat|vino|turism|hotel|evento|boda|fotograf/i,
  },
  vitrina: {
    id: 'vitrina', nombre: 'Vitrina', detalle: 'Muchos productos a la vista, con el precio bien grande.',
    portada: 'vitrina', pagina: 'vitrina', apertura: 'vitrina', porPagina: [4, 6], porOmision: 4,
    pistas: /tienda|bodega|market|abarrote|celular|electr[oó]nic|repuest|farmac|licor|venta|ofert|tecnolog/i,
  },
  tecnico: {
    id: 'tecnico', nombre: 'Ficha técnica', detalle: 'Ordenado como una hoja de datos, para vender con precisión.',
    portada: 'tecnico', pagina: 'tecnico', apertura: 'tecnico', porPagina: [3, 4], porOmision: 3,
    pistas: /transport|log[ií]stic|industri|constru|ferreter|maquinar|metal|ingenier|repuest|import|mayorist|herramient/i,
  },
  cercano: {
    id: 'cercano', nombre: 'Cercano', detalle: 'Tarjetas cálidas con bordes suaves, de tú a tú.',
    portada: 'cercano', pagina: 'cercano', apertura: 'cercano', porPagina: [2, 3], porOmision: 3,
    pistas: /casera|hecho a mano|artesan|manualidad|mascota|veterinar|clase|taller|barrio|costur|cuidado/i,
  },
  carta: {
    id: 'carta', nombre: 'Carta', detalle: 'Una lista en dos columnas con foto pequeña y precio, como una carta.',
    portada: 'letras', pagina: 'lista', apertura: 'centrada', porPagina: [6, 8, 10], porOmision: 8,
    pistas: /comida|restaurant|cevich|poller|pollo|pizz|hamburg|caf|bar\b|juguer|panader|reposter|men[uú]|delivery|sal[oó]n|peluquer|barber|spa|lavander|servicio/i,
  },
  mosaico: {
    id: 'mosaico', nombre: 'Mosaico', detalle: 'Tarjetas con foto y precio, y el nombre de la sección en una banda al costado.',
    portada: 'corporativa', pagina: 'tarjetas', apertura: 'banda', porPagina: [4, 6], porOmision: 6,
    pistas: /mueble|hogar|decoraci|colch|cocina|ferreter|tecnolog|celular|electr|repuest|tienda|bodega|constru|ropa|calzad|zapat/i,
  },
  bandas: {
    id: 'bandas', nombre: 'Bandas', detalle: 'Un producto por franja: el texto a un lado y la foto grande al otro.',
    portada: 'entrelineas', pagina: 'bandas', apertura: 'vitrina', porPagina: [3, 4], porOmision: 3,
    pistas: /panader|pastel|reposter|chocolat|torta|accesori|joy|bolso|cartera|perfum|cosm[eé]t|vino|gourmet|caf|artesan|cer[aá]mic/i,
  },
  alegre: {
    id: 'alegre', nombre: 'Alegre', detalle: 'Colores suaves, dibujitos y tarjetas redondeadas.',
    portada: 'etiqueta', pagina: 'redondas', apertura: 'cercano', porPagina: [4, 6], porOmision: 4,
    pistas: /papeler|librer|[uú]tiles|juguet|ni[nñ]|beb[eé]|regal|manualid|mascota|dulce|golosin|fiesta|helad|ropa|moda|polo|accesori/i,
  },
  festivo: {
    id: 'festivo', nombre: 'De temporada', detalle: 'Un borde de figuras en la portada, para fiestas y campañas.',
    portada: 'festiva', pagina: 'redondas', apertura: 'cercano', porPagina: [4, 6], porOmision: 6,
    pistas: /regal|fiesta|navid|juguet|dulce|golosin|panet|chocolat|decoraci|evento|detalle|flor/i,
  },
};

export const esDiseno = (valor: unknown): valor is IdDeDiseno => typeof valor === 'string' && (DISENOS_DE_CATALOGO as readonly string[]).includes(valor);

/** Todas las cantidades por página que algún diseño ofrece. */
export const CANTIDADES_POR_PAGINA = [...new Set(DISENOS_DE_CATALOGO.flatMap((d) => DISENO[d].porPagina))].sort((a, b) => a - b);

/**
 * El diseño y los productos por página con que sale el PDF: el que eligió el
 * dueño o, si no eligió, el de la presentación de la marca; y la cantidad que
 * pidió si ese diseño la ofrece, si no la del diseño.
 */
export function disenoDelCatalogo(estilo: EstiloDePresentacion, elegido?: IdDeDiseno | null, porPagina?: number | null): { diseno: DisenoDeCatalogo; porPagina: number } {
  const diseno = DISENO[elegido && esDiseno(elegido) ? elegido : estilo];
  return { diseno, porPagina: porPagina && diseno.porPagina.includes(porPagina) ? porPagina : diseno.porOmision };
}

/** Orden para completar las sugerencias con diseños que se ven distintos entre sí. */
const ORDEN_DE_RELLENO: IdDeDiseno[] = ['carta', 'mosaico', 'bandas', 'alegre', 'vitrina', 'editorial', 'cercano', 'tecnico', 'festivo'];

/**
 * Los tres diseños que el equipo le sugiere al dueño: primero el de la
 * presentación que eligió el Estratega para su marca, y luego los dos que
 * mejor le quedan a su rubro, sin repetir la forma de armar las páginas. En
 * noviembre y diciembre suma puntos el de temporada.
 */
export function sugerirDisenos({ rubro, estilo, fecha = new Date(), cuantos = 3 }: {
  rubro: string;
  estilo: EstiloDePresentacion;
  fecha?: Date;
  cuantos?: number;
}): IdDeDiseno[] {
  const temporada = fecha.getMonth() >= 10;
  const puntos = (id: IdDeDiseno) => (DISENO[id].pistas.test(rubro) ? 3 : 0) + (id === 'festivo' && temporada ? 2 : 0) - (id === 'festivo' && !temporada ? 1 : 0);
  const elegidos: IdDeDiseno[] = [estilo];
  const candidatos = ORDEN_DE_RELLENO.filter((id) => id !== estilo)
    .map((id, orden) => ({ id, puntos: puntos(id), orden }))
    .sort((a, b) => b.puntos - a.puntos || a.orden - b.orden);
  for (const { id } of candidatos) {
    if (elegidos.length >= cuantos) break;
    // Que se vean distintos: no dos con las mismas páginas.
    if (elegidos.some((e) => DISENO[e].pagina === DISENO[id].pagina)) continue;
    elegidos.push(id);
  }
  return elegidos;
}
