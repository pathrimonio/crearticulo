import {
  colorPorRol,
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
  if (precio === null || precio === undefined) return 'Consultar precio';
  try {
    return new Intl.NumberFormat('es-PE', { style: 'currency', currency: moneda }).format(precio);
  } catch {
    return `${moneda} ${precio.toFixed(2)}`;
  }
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
