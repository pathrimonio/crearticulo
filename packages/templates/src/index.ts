import {
  colorPorRol,
  contraste,
  textoDePrecio,
  textoLegibleSobre,
  type PropuestaMarca,
  type RolDeColor,
} from '@crearticulo/agents';

/**
 * Variables CSS de una marca. Todas las plantillas (vista previa, páginas del
 * catálogo, posts y etiquetas) se pintan con estas variables, y el texto va
 * siempre como texto HTML encima, nunca dentro de una imagen generada.
 */
export type VariablesDeMarca = Record<`--${string}`, string>;

const ROLES: RolDeColor[] = ['primario', 'secundario', 'acento', 'fondo', 'texto', 'apoyo'];

export function variablesDeMarca(marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>): VariablesDeMarca {
  const fondo = colorPorRol(marca, 'fondo') ?? '#FFFFFF';
  const texto = colorPorRol(marca, 'texto') ?? textoLegibleSobre(fondo);
  const primario = colorPorRol(marca, 'primario') ?? texto;
  const variables: VariablesDeMarca = {
    '--fuente-titulos': `'${marca.tipografias.titulos}', Georgia, serif`,
    '--fuente-cuerpo': `'${marca.tipografias.cuerpo}', system-ui, sans-serif`,
  };
  for (const rol of ROLES) {
    const color = colorPorRol(marca, rol)
      ?? (rol === 'secundario' || rol === 'apoyo' ? fondo : rol === 'acento' ? primario : undefined);
    if (!color) continue;
    variables[`--color-${rol}`] = color;
    variables[`--color-sobre-${rol}`] = textoLegibleSobre(color, rol === 'fondo' ? texto : undefined);
  }
  variables['--color-fondo'] = fondo;
  variables['--color-texto'] = texto;
  variables['--color-primario'] = primario;
  // El primario como texto sobre el fondo (antetítulos, números): si no se lee, el color de texto.
  variables['--color-primario-legible'] = contraste(primario, fondo) >= 4.5 ? primario : texto;
  return variables;
}

/** Enlace de Google Fonts para cargar las 2 tipografías de la marca. */
export function urlDeTipografias(marca: Pick<PropuestaMarca, 'tipografias'>): string {
  const familias = [...new Set([marca.tipografias.titulos, marca.tipografias.cuerpo])]
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;600;700`);
  return `https://fonts.googleapis.com/css2?${familias.join('&')}&display=swap`;
}

/** Precio con la moneda del negocio, en formato peruano (S/ 45.00). */
export function formatearPrecio(precio: number | null | undefined, moneda = 'PEN'): string {
  return textoDePrecio(precio, moneda);
}

/** Datos que pinta una plantilla: el texto entra como dato, no como píxeles. */
export interface ProductoDePlantilla {
  /** Un servicio se muestra con su etiqueta; sin tipo es un producto. */
  tipo?: 'producto' | 'servicio';
  nombre: string;
  precio?: number | null;
  foto_url?: string | null;
}

/**
 * Cómo dibujar la foto según la composición del Diseñador (HU07). Solo usa
 * CSS sobre la foto original: encuadre con object-position y scale, y luz y
 * color con filter. Así la foto original no se modifica y el producto se ve
 * como es.
 */
export interface ComposicionDePlantilla {
  encuadre: { centro_x: number; centro_y: number; zoom: number };
  ajustes: { brillo: number; contraste: number; saturacion: number; calidez: number };
}

export interface EstiloDeFoto {
  objectPosition: string;
  transform: string;
  transformOrigin: string;
  filter: string;
}

const redondear = (n: number) => Math.round(n * 1000) / 1000;

export function estiloDeFoto(composicion: ComposicionDePlantilla): EstiloDeFoto {
  const { centro_x, centro_y, zoom } = composicion.encuadre;
  const { brillo, contraste, saturacion, calidez } = composicion.ajustes;
  const x = `${redondear(centro_x * 100)}%`;
  const y = `${redondear(centro_y * 100)}%`;
  const filtros = [`brightness(${redondear(brillo)})`, `contrast(${redondear(contraste)})`, `saturate(${redondear(saturacion)})`];
  // Calentar: un poco de sepia. Enfriar: girar el tono hacia el azul.
  if (calidez > 0) filtros.push(`sepia(${redondear(calidez)})`);
  if (calidez < 0) filtros.push(`hue-rotate(${redondear(calidez * 40)}deg)`);
  return {
    objectPosition: `${x} ${y}`,
    transform: `scale(${redondear(zoom)})`,
    transformOrigin: `${x} ${y}`,
    filter: filtros.join(' '),
  };
}

/**
 * HU10: el mismo encuadre que estiloDeFoto, para dibujar la foto en un lienzo
 * (los JPG y las imágenes del PDF). Devuelve qué parte de la foto entra en la
 * caja, como lo haría object-fit: cover con object-position y scale.
 */
export function recorteDeFoto(
  foto: { ancho: number; alto: number },
  caja: { ancho: number; alto: number },
  encuadre: ComposicionDePlantilla['encuadre'],
): { x: number; y: number; ancho: number; alto: number } {
  const escala = Math.max(caja.ancho / foto.ancho, caja.alto / foto.alto);
  const dx = (caja.ancho - foto.ancho * escala) * encuadre.centro_x;
  const dy = (caja.alto - foto.alto * escala) * encuadre.centro_y;
  const zoom = Math.max(1, encuadre.zoom);
  // El zoom crece desde el punto de encuadre: se ve una caja más chica alrededor de él.
  const origenX = encuadre.centro_x * caja.ancho;
  const origenY = encuadre.centro_y * caja.alto;
  const x0 = origenX * (1 - 1 / zoom);
  const y0 = origenY * (1 - 1 / zoom);
  return {
    x: (x0 - dx) / escala,
    y: (y0 - dy) / escala,
    ancho: caja.ancho / zoom / escala,
    alto: caja.alto / zoom / escala,
  };
}

// El PDF, los JPG y la hoja de cálculo (HU10) están en '@crearticulo/templates/descargas',
// aparte, para que la web los cargue solo al llegar a las descargas.

// ---------------------------------------------------------------------------
// Identidad de marca en la página y fichas de estilo revista.

const PALABRAS_MENORES = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'con', 'para', 'por', 'a', 'al', 'the', 'and', '&']);

/**
 * El monograma del negocio: las iniciales de sus 2 primeras palabras con
 * peso ("Dulce Pacha" → "DP", "Casa de la Torta" → "CT"). Con una sola
 * palabra, su inicial. Es el sello de la marca en la cabecera y en el PDF.
 */
export function monograma(nombre: string): string {
  const palabras = nombre
    .normalize('NFC')
    .split(/[\s\-_/.,]+/)
    .map((p) => p.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  const conPeso = palabras.filter((p) => !PALABRAS_MENORES.has(p.toLowerCase()));
  const elegidas = (conPeso.length ? conPeso : palabras).slice(0, 2);
  const letras = elegidas.map((p) => [...p][0]!.toUpperCase()).join('');
  return letras || '·';
}

/** Tipografías con remate (serif): en el PDF se dibujan con Times; las demás con Helvetica. */
const TIPOGRAFIAS_SERIF = new Set<string>([
  'Playfair Display',
  'Fraunces',
  'Lora',
  'Merriweather',
  'Cormorant Garamond',
  'DM Serif Display',
  'Abril Fatface',
]);

export function esTipografiaSerif(tipografia: string): boolean {
  return TIPOGRAFIAS_SERIF.has(tipografia);
}

/** "01", "02"… como los números de sección de una revista. */
export function numeroDeRevista(n: number): string {
  return String(Math.max(0, Math.trunc(n))).padStart(2, '0');
}

/**
 * El fondo del panel del negocio: el color de fondo de su marca si es claro
 * (así toda la página se siente suya), o null si es oscuro, porque las tarjetas
 * de trabajo (formularios, avisos) están pensadas para fondos claros.
 */
export function fondoDePanel(marca: Pick<PropuestaMarca, 'paleta'>): string | null {
  const fondo = colorPorRol(marca, 'fondo');
  if (!fondo) return null;
  return textoLegibleSobre(fondo) === '#000000' ? fondo : null;
}
