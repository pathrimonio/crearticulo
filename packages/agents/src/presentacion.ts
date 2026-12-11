import { z } from 'zod';

/**
 * Cómo se presentan las fichas y la página del negocio. Lo decide el
 * Estratega de marca junto con los colores y las tipografías, según el rubro
 * y cómo se hace marketing en él: una pastelería de autor puede verse como
 * revista, pero un transporte de carga se presenta como ficha técnica.
 */
export const ESTILOS_DE_PRESENTACION = ['editorial', 'vitrina', 'tecnico', 'cercano'] as const;
export type EstiloDePresentacion = (typeof ESTILOS_DE_PRESENTACION)[number];

export const DENSIDADES = ['aireada', 'equilibrada', 'compacta'] as const;
export const ESQUINAS = ['rectas', 'suaves', 'redondas'] as const;

export const Presentacion = z.object({
  estilo: z.enum(ESTILOS_DE_PRESENTACION),
  densidad: z.enum(DENSIDADES).default('equilibrada'),
  esquinas: z.enum(ESQUINAS).default('suaves'),
  /** Por qué este estilo le sirve al rubro, en palabras para el dueño. */
  motivo: z.string().trim().min(10).max(300),
});
export type Presentacion = z.infer<typeof Presentacion>;

/** Para el dueño y para el prompt del Estratega: qué es cada estilo y a quién le sirve. */
export const ESTILO_DE_PRESENTACION: Record<EstiloDePresentacion, { nombre: string; descripcion: string; rubros: string }> = {
  editorial: {
    nombre: 'Editorial, como revista',
    descripcion: 'La foto a toda página, el nombre en grande, una entrada con letra capitular. Vende deseo y experiencia.',
    rubros: 'moda, belleza, decoración, joyería, gastronomía de autor, pastelería fina, regalos, turismo, eventos',
  },
  vitrina: {
    nombre: 'Vitrina comercial',
    descripcion: 'Producto al frente, precio bien visible y lo esencial en pocas líneas. Vende rápido y se recorre fácil.',
    rubros: 'tiendas, bodegas, minimarkets, comida rápida, tecnología de consumo, repuestos, ofertas, muchos productos',
  },
  tecnico: {
    nombre: 'Ficha técnica',
    descripcion: 'Ordenada como una hoja de especificaciones: datos en filas, foto de apoyo y pedido de cotización. Vende confianza y precisión.',
    rubros: 'industria, transporte y logística, construcción, ferretería, maquinaria, servicios a empresas, salud y servicios profesionales',
  },
  cercano: {
    nombre: 'Cercano y artesanal',
    descripcion: 'Tarjetas cálidas con bordes suaves, beneficios con check y un trato de tú a tú. Vende cercanía y confianza en quien lo hace.',
    rubros: 'emprendimientos caseros, manualidades, servicios del barrio, mascotas, clases y talleres, cuidado personal, comida casera',
  },
};

const PISTAS: [EstiloDePresentacion, RegExp][] = [
  ['tecnico', /transport|log[ií]stic|carga|industri|constru|ferreter|maquinar|metal|minerí|miner|ingenier|consultor|contab|legal|abogad|cl[ií]nic|m[eé]dic|dental|laborator|seguridad|tecnolog[ií]a para|software|b2b|import|export|distribui|mayorist/i],
  ['vitrina', /tienda|bodega|market|abarrote|comida r[aá]pida|pollo|pizzer|celular|electr[oó]nic|repuest|librer|farmac|licor|venta de|retail|ofert/i],
  ['editorial', /moda|boutique|belleza|est[eé]tica|joy|decoraci|interior|autor|gourmet|alta pasteler|chocolat|vino|caf[eé] de especialidad|turism|hotel|evento|boda|fotograf|dise[nñ]o|\barte\b/i],
  ['cercano', /casera|hecho a mano|artesan|manualidad|mascota|veterinar|clase|taller|curso|ni[nñ]o|barrio|reposter|panader|comida|lavander|costur/i],
];

/**
 * Para las marcas guardadas antes de que el Estratega decidiera la
 * presentación: se elige por el rubro y el estilo de la marca. Si nada calza,
 * la vitrina, que sirve para casi todo.
 */
export function presentacionPorDefecto(rubro: string, estilo = ''): Presentacion {
  const texto = `${rubro} ${estilo}`;
  const elegido = PISTAS.find(([, pista]) => pista.test(texto))?.[0] ?? 'vitrina';
  return {
    estilo: elegido,
    densidad: elegido === 'tecnico' ? 'compacta' : elegido === 'editorial' ? 'aireada' : 'equilibrada',
    esquinas: elegido === 'tecnico' ? 'rectas' : elegido === 'cercano' ? 'redondas' : 'suaves',
    motivo: 'Elegida por el rubro del negocio, porque esta versión de la marca no traía una presentación.',
  };
}

/** La presentación de una marca: la que decidió el Estratega o, si no la tiene, la del rubro. */
export function presentacionDe(marca: { presentacion?: Presentacion | null; estilo?: string | null }, rubro: string): Presentacion {
  const lectura = Presentacion.safeParse(marca.presentacion);
  return lectura.success ? lectura.data : presentacionPorDefecto(rubro, marca.estilo ?? '');
}
