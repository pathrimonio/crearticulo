import { TIPOGRAFIAS_DISPONIBLES, colorPorRol, textoLegibleSobre, type PropuestaMarca } from '@crearticulo/agents';
import { disenoDeRecorte, formatearPrecio, mezclar, textoDeContacto, type FondoDeRecortePlantilla } from '@crearticulo/templates';

/**
 * El flyer de un producto, armado por capas: el fondo, las formas de la marca,
 * el producto, el logo, los textos y las redes. Todo se mide en píxeles del
 * flyer final (1080 de ancho), así lo que el dueño ve es lo que descarga. Este
 * archivo no toca el navegador: arma y cambia diseños, y la varita elige el
 * diseño según la forma del producto.
 */

export const FORMATOS_DE_FLYER = ['post', 'ficha', 'historia'] as const;
export type FormatoDeFlyer = (typeof FORMATOS_DE_FLYER)[number];

export const MEDIDA_DE_FLYER: Record<FormatoDeFlyer, { nombre: string; detalle: string; ancho: number; alto: number }> = {
  post: { nombre: 'Post cuadrado', detalle: '1080 × 1080, para el feed', ancho: 1080, alto: 1080 },
  ficha: { nombre: 'Post vertical', detalle: '1080 × 1350, ocupa más pantalla', ancho: 1080, alto: 1350 },
  historia: { nombre: 'Historia', detalle: '1080 × 1920, para historias y estados', ancho: 1080, alto: 1920 },
};

export type Alineacion = 'left' | 'center' | 'right';

/**
 * Para qué sale la pieza: la imagen de perfil del producto (la cuadrada de
 * siempre), un flyer o la ficha del catálogo. Las tres se editan por capas.
 */
export const USOS = ['perfil', 'flyer', 'catalogo'] as const;
export type Uso = (typeof USOS)[number];
export const NOMBRE_DE_USO: Record<Uso, string> = { perfil: 'Perfil', flyer: 'Flyer', catalogo: 'Ficha del catálogo' };
export const DETALLE_DE_USO: Record<Uso, string> = {
  perfil: 'La imagen cuadrada del producto, con su nombre y precio, como en tu catálogo y tus redes.',
  flyer: 'Un aviso para redes y estados, con el precio destacado y tus contactos.',
  catalogo: 'La ficha del producto, con sus características, para compartir o imprimir.',
};
/** La medida con la que arranca cada uso, y la plantilla del perfil y de la ficha. */
export const FORMATO_DEL_USO: Record<Uso, FormatoDeFlyer> = { perfil: 'post', flyer: 'post', catalogo: 'ficha' };

export type FondoDeMarca = FondoDeRecortePlantilla;

interface CapaBase {
  id: string;
  /** Cómo se llama en la lista de capas. */
  nombre: string;
  visible: boolean;
}

export interface CapaFondo extends CapaBase {
  tipo: 'fondo';
  /**
   * 'foto': la imagen a sangre, con una capa del color de la marca encima.
   * 'marca': uno de los fondos de marca de las imágenes (estudio, formas, podio…).
   */
  estilo: 'solido' | 'degradado' | 'radial' | 'foto' | 'marca';
  /** Solo para 'marca': cuál de los fondos de marca. */
  fondoDeMarca?: FondoDeMarca;
  colores: [string, string];
  /** Solo para 'foto': cuánto tapa el color de la marca (0 a 1). */
  velo: number;
}

export interface CapaForma extends CapaBase {
  tipo: 'forma';
  /** estallido: la estrella de oferta; diagonal: una franja inclinada que cruza la caja. */
  figura: 'circulo' | 'rectangulo' | 'puntos' | 'ondas' | 'estallido' | 'diagonal';
  x: number;
  y: number;
  ancho: number;
  alto: number;
  color: string;
  opacidad: number;
}

export interface CapaProducto extends CapaBase {
  tipo: 'producto';
  /** La caja donde cabe el producto; se apoya abajo y al centro. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
  sombra: boolean;
  /** Para una foto con fondo: esquinas redondeadas y un borde de la marca. */
  marco: string | null;
  /** Una escena con IA: la imagen llena la caja de borde a borde, sin marco ni sombra. */
  relleno?: boolean;
}

export interface CapaLogo extends CapaBase {
  tipo: 'logo';
  x: number;
  y: number;
  lado: number;
  /** 'circulo': el logo en un sello redondo; 'libre': tal cual, sin fondo. */
  forma: 'circulo' | 'libre';
}

export type RolDeTexto = 'titulo' | 'precio' | 'etiqueta' | 'llamado' | 'detalles' | 'contacto' | 'direccion' | 'negocio' | 'aviso' | 'libre';

export interface CapaTexto extends CapaBase {
  tipo: 'texto';
  rol: RolDeTexto;
  texto: string;
  /** La esquina de arriba a la izquierda de la caja; el texto se parte en su ancho. */
  x: number;
  y: number;
  ancho: number;
  tamano: number;
  color: string;
  fuente: string;
  peso: 400 | 600 | 700 | 800;
  alinear: Alineacion;
  mayusculas: boolean;
  /** Una pastilla de color detrás del texto, o null. */
  pastilla: string | null;
}

export interface CapaRedes extends CapaBase {
  tipo: 'redes';
  x: number;
  y: number;
  tamano: number;
  color: string;
  tinta: string;
  /** Las iniciales de cada red que el negocio tiene: WA, IG, TT, FB, WEB. */
  redes: string[];
}

export type Capa = CapaFondo | CapaForma | CapaProducto | CapaLogo | CapaTexto | CapaRedes;
export type TipoDeCapa = Capa['tipo'];

export interface DisenoDeFlyer {
  version: 1;
  formato: FormatoDeFlyer;
  /** La plantilla de la que salió, para la varita y para "volver al sugerido". */
  plantilla: IdDePlantilla;
  /** Para qué sale; sin dato, es un flyer (los diseños guardados antes de los usos). */
  uso?: Uso;
  /** De abajo hacia arriba: la primera se pinta primero. */
  capas: Capa[];
}

/** Todo lo del negocio y del producto que puede ir en un flyer. */
export interface DatosDelFlyer {
  negocio: { nombre: string; frase: string; moneda: string; tieneLogo: boolean };
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  producto: {
    nombre: string;
    precio: number | null;
    caracteristicas: string[];
    /** La foto es de la marca que lo fabrica, no del dueño. */
    ilustrativa?: boolean;
    /** La sección del catálogo, para la insignia de la ficha. */
    categoria?: string | null;
  };
  /** WhatsApp, redes y dirección, como los dejó el dueño. */
  contacto: Partial<Record<'whatsapp' | 'instagram' | 'tiktok' | 'facebook' | 'web' | 'direccion', string | null>>;
}

// ---------------------------------------------------------------------------
// La forma del producto

export type FormaDelProducto = 'vertical' | 'horizontal' | 'cuadrado';

export const NOMBRE_DE_FORMA: Record<FormaDelProducto, string> = {
  vertical: 'alto y angosto',
  horizontal: 'ancho y bajo',
  cuadrado: 'parejo',
};

/** Alto entre ancho: más de 1.25 es vertical (una botella), menos de 0.8 horizontal (una placa, unas zapatillas). */
export function formaDelProducto(ancho: number, alto: number): FormaDelProducto {
  if (!(ancho > 0) || !(alto > 0)) return 'cuadrado';
  const proporcion = alto / ancho;
  if (proporcion > 1.25) return 'vertical';
  if (proporcion < 0.8) return 'horizontal';
  return 'cuadrado';
}

// ---------------------------------------------------------------------------
// Fuentes

/** Las que solo vienen en un grosor: se piden a Google Fonts sin grosores. */
export const FUENTES_DE_UN_GROSOR = new Set(['Bebas Neue', 'Abril Fatface', 'Pacifico', 'DM Serif Display']);

/** Las fuentes para elegir: primero las 2 de la marca, para cuidar el branding, y luego el resto. */
export function fuentesParaElegir(marca: Pick<PropuestaMarca, 'tipografias'>): { deLaMarca: string[]; otras: string[] } {
  const deLaMarca = [...new Set([marca.tipografias.titulos, marca.tipografias.cuerpo])];
  return { deLaMarca, otras: TIPOGRAFIAS_DISPONIBLES.filter((f) => !deLaMarca.includes(f)) };
}

/** Enlace de Google Fonts para una fuente, con los grosores que tiene. */
export function urlDeFuente(familia: string): string {
  const nombre = encodeURIComponent(familia).replace(/%20/g, '+');
  return `https://fonts.googleapis.com/css2?family=${nombre}${FUENTES_DE_UN_GROSOR.has(familia) ? '' : ':wght@400;600;700;800'}&display=swap`;
}

// ---------------------------------------------------------------------------
// Colores de la marca

export interface ColoresDelFlyer {
  fondo: string;
  texto: string;
  primario: string;
  secundario: string;
  acento: string;
  /** Lo que se lee encima de cada uno. */
  sobrePrimario: string;
  sobreAcento: string;
  sobreFondo: string;
}

export function coloresDelFlyer(marca: Pick<PropuestaMarca, 'paleta'>): ColoresDelFlyer {
  const fondo = colorPorRol(marca, 'fondo') ?? '#FFFFFF';
  const texto = colorPorRol(marca, 'texto') ?? textoLegibleSobre(fondo);
  const primario = colorPorRol(marca, 'primario') ?? texto;
  const acento = colorPorRol(marca, 'acento') ?? primario;
  const secundario = colorPorRol(marca, 'secundario') ?? mezclar(fondo, primario, 0.2);
  return {
    fondo, texto, primario, secundario, acento,
    sobrePrimario: textoLegibleSobre(primario),
    sobreAcento: textoLegibleSobre(acento),
    sobreFondo: textoLegibleSobre(fondo, texto),
  };
}

/** Los colores para elegir en el editor: los de la paleta de la marca, sin repetir, y blanco y negro. */
export function coloresParaElegir(marca: Pick<PropuestaMarca, 'paleta'>): { hex: string; nombre: string }[] {
  const vistos = new Set<string>();
  const lista: { hex: string; nombre: string }[] = [];
  for (const c of [...marca.paleta.map((c) => ({ hex: c.hex.toUpperCase(), nombre: c.nombre })), { hex: '#FFFFFF', nombre: 'Blanco' }, { hex: '#000000', nombre: 'Negro' }]) {
    if (vistos.has(c.hex)) continue;
    vistos.add(c.hex);
    lista.push(c);
  }
  return lista;
}

// ---------------------------------------------------------------------------
// Textos que salen de los datos del negocio

export function textoDePrecio(datos: DatosDelFlyer): string {
  return datos.producto.precio === null ? 'Consultar precio' : formatearPrecio(datos.producto.precio, datos.negocio.moneda);
}

export function textoDeLlamado(datos: DatosDelFlyer): string {
  return datos.contacto.whatsapp?.trim() ? '¡Pídelo por WhatsApp!' : '¡Pídelo hoy!';
}

/** "Escríbenos 924 215 320", o la primera red que haya. */
export function textoDeContactoPrincipal(datos: DatosDelFlyer): string {
  const wa = textoDeContacto('whatsapp', datos.contacto.whatsapp);
  if (wa) return `Escríbenos ${wa}`;
  for (const red of ['instagram', 'facebook', 'tiktok', 'web'] as const) {
    const texto = textoDeContacto(red, datos.contacto[red]);
    if (texto) return texto;
  }
  return '';
}

const INICIAL_DE_RED = { whatsapp: 'WA', instagram: 'IG', tiktok: 'TT', facebook: 'FB', web: 'WEB' } as const;

export function redesDelFlyer(datos: DatosDelFlyer): string[] {
  return (Object.keys(INICIAL_DE_RED) as (keyof typeof INICIAL_DE_RED)[])
    .filter((red) => textoDeContacto(red, datos.contacto[red]))
    .map((red) => INICIAL_DE_RED[red]);
}

/** Un tamaño de título que entra en 2 líneas: más chico mientras más largo es el nombre. */
export function tamanoDeTitulo(texto: string, ancho: number, base: number): number {
  const largo = Math.max(1, texto.trim().length);
  // Unas 0.55 letras por cada píxel de tamaño en una línea, en 2 líneas.
  const cabe = (ancho * 2) / (largo * 0.58);
  return Math.round(Math.max(base * 0.45, Math.min(base, cabe)));
}

// ---------------------------------------------------------------------------
// Plantillas

export const PLANTILLAS = ['vitrina', 'columna', 'banda', 'foto', 'limpio', 'perfil', 'catalogo'] as const;
export type IdDePlantilla = (typeof PLANTILLAS)[number];

export const PLANTILLA: Record<IdDePlantilla, { nombre: string; detalle: string }> = {
  vitrina: { nombre: 'Vitrina', detalle: 'El producto al centro, el nombre grande arriba y el precio destacado.' },
  columna: { nombre: 'Columna', detalle: 'El producto a un lado y los datos en columna. Para productos altos.' },
  banda: { nombre: 'Banda', detalle: 'El producto a lo ancho y una franja con el precio y el contacto. Para productos anchos.' },
  foto: { nombre: 'Foto con marca', detalle: 'La imagen completa de fondo con los colores, el logo y los datos del negocio.' },
  limpio: { nombre: 'Limpio', detalle: 'Fondo claro de la marca, mucho aire y un marco fino.' },
  perfil: { nombre: 'Perfil', detalle: 'El producto sobre el fondo de tu marca, con el nombre y el precio abajo.' },
  catalogo: { nombre: 'Ficha del catálogo', detalle: 'El producto arriba y sus datos y características abajo.' },
};

/** Las plantillas de flyer: las que ofrecen la varita y las referencias. */
export const PLANTILLAS_DE_FLYER = ['vitrina', 'columna', 'banda', 'foto', 'limpio'] as const;

/** La plantilla con la que arranca cada uso que no es flyer. */
export const PLANTILLA_DEL_USO: Record<Exclude<Uso, 'flyer'>, IdDePlantilla> = { perfil: 'perfil', catalogo: 'catalogo' };

let contador = 0;
const nuevoId = (prefijo: string) => `${prefijo}-${Date.now().toString(36)}-${(contador++).toString(36)}`;

interface Medidas {
  W: number;
  H: number;
  /** Lo que se puede leer: en una historia, sin el 14 % de arriba ni el 20 % de abajo. */
  arriba: number;
  abajo: number;
}

function medidas(formato: FormatoDeFlyer): Medidas {
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[formato];
  if (formato === 'historia') return { W, H, arriba: Math.round(H * 0.14), abajo: Math.round(H * 0.8) };
  return { W, H, arriba: 0, abajo: H };
}

function texto(datos: DatosDelFlyer, rol: RolDeTexto, nombre: string, valor: string, resto: Partial<CapaTexto> & Pick<CapaTexto, 'x' | 'y' | 'ancho' | 'tamano' | 'color'>): CapaTexto {
  return {
    id: nuevoId(rol),
    tipo: 'texto',
    rol,
    nombre,
    visible: true,
    texto: valor,
    fuente: rol === 'titulo' || rol === 'precio' || rol === 'negocio' ? datos.marca.tipografias.titulos : datos.marca.tipografias.cuerpo,
    peso: rol === 'titulo' || rol === 'precio' ? 800 : rol === 'detalles' || rol === 'libre' ? 600 : 700,
    alinear: 'left',
    mayusculas: false,
    pastilla: null,
    ...resto,
  };
}

const logo = (x: number, y: number, lado: number, datos: DatosDelFlyer): CapaLogo =>
  ({ id: nuevoId('logo'), tipo: 'logo', nombre: datos.negocio.tieneLogo ? 'Logo' : 'Iniciales del negocio', visible: true, x, y, lado, forma: 'circulo' });

function redes(datos: DatosDelFlyer, x: number, y: number, tamano: number, color: string, tinta: string): CapaRedes[] {
  const lista = redesDelFlyer(datos);
  if (lista.length === 0) return [];
  return [{ id: nuevoId('redes'), tipo: 'redes', nombre: 'Redes', visible: true, x, y, tamano, color, tinta, redes: lista }];
}

const forma = (figura: CapaForma['figura'], x: number, y: number, ancho: number, alto: number, color: string, opacidad: number, nombre = 'Forma'): CapaForma =>
  ({ id: nuevoId('forma'), tipo: 'forma', nombre, visible: true, figura, x, y, ancho, alto, color, opacidad });

const producto = (x: number, y: number, ancho: number, alto: number, marco: string | null = null): CapaProducto =>
  ({ id: nuevoId('producto'), tipo: 'producto', nombre: 'Producto', visible: true, x, y, ancho, alto, sombra: marco === null, marco });

const fondo = (estilo: CapaFondo['estilo'], colores: [string, string], velo = 0.55): CapaFondo =>
  ({ id: nuevoId('fondo'), tipo: 'fondo', nombre: 'Fondo', visible: true, estilo, colores, velo });

const fondoDeMarca = (cual: FondoDeMarca, c: ColoresDelFlyer): CapaFondo =>
  ({ ...fondo('marca', [c.fondo, c.primario]), nombre: 'Fondo de marca', fondoDeMarca: cual });

/** Los textos de contacto y dirección al pie, en pastillas, si el negocio los tiene. */
function pie(datos: DatosDelFlyer, m: Medidas, y: number, c: { fondo: string; tinta: string }, tamano: number): CapaTexto[] {
  const capas: CapaTexto[] = [];
  const contacto = textoDeContactoPrincipal(datos);
  const direccion = datos.contacto.direccion?.trim() ?? '';
  const margen = m.W * 0.06;
  const mitad = (m.W - margen * 3) / 2;
  if (contacto) {
    capas.push(texto(datos, 'contacto', 'Contacto', contacto, {
      x: margen, y, ancho: direccion ? mitad : m.W - margen * 2, tamano, color: c.tinta, pastilla: c.fondo, alinear: direccion ? 'left' : 'center',
    }));
  }
  if (direccion) {
    capas.push(texto(datos, 'direccion', 'Dirección', direccion, {
      x: contacto ? margen * 2 + mitad : margen, y, ancho: contacto ? mitad : m.W - margen * 2, tamano: tamano * 0.9, color: c.tinta, pastilla: c.fondo,
      alinear: contacto ? 'right' : 'center', mayusculas: true,
    }));
  }
  return capas;
}

function detalles(datos: DatosDelFlyer): string {
  return datos.producto.caracteristicas.slice(0, 3).map((c) => `• ${c}`).join('\n');
}

function vitrina(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer): Capa[] {
  const { W, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.06;
  const tituloTam = tamanoDeTitulo(datos.producto.nombre, W - margen * 2, W * 0.105);
  const yTitulo = arriba + alto * 0.17;
  const yProducto = yTitulo + tituloTam * 2.5;
  const altoProducto = abajo - alto * 0.2 - yProducto;
  return [
    fondo('radial', [mezclar(c.acento, '#FFFFFF', 0.25), c.primario]),
    forma('circulo', W * 0.62, arriba + alto * 0.42, W * 0.62, W * 0.62, c.acento, 0.35, 'Círculo'),
    forma('circulo', -W * 0.18, arriba + alto * 0.6, W * 0.45, W * 0.45, c.secundario, 0.25, 'Círculo'),
    forma('puntos', margen, arriba + alto * 0.36, W * 0.16, W * 0.1, c.sobrePrimario, 0.6, 'Puntos'),
    forma('ondas', W * 0.76, arriba + alto * 0.66, W * 0.18, W * 0.07, c.sobrePrimario, 0.8, 'Ondas'),
    logo(margen, arriba + alto * 0.03, W * 0.13, datos),
    ...redes(datos, W - margen - W * 0.3, arriba + alto * 0.06, W * 0.045, c.sobrePrimario, c.primario),
    texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
      x: margen, y: yTitulo, ancho: W - margen * 2, tamano: tituloTam, color: c.sobrePrimario, alinear: 'center', mayusculas: true,
    }),
    producto(W * 0.14, yProducto, W * 0.72, altoProducto),
    texto(datos, 'etiqueta', 'Antes del precio', 'Precio', {
      x: W * 0.72, y: yProducto + altoProducto * 0.18, ancho: W * 0.24, tamano: W * 0.035, color: c.sobrePrimario, alinear: 'center', mayusculas: true,
    }),
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: W * 0.6, y: yProducto + altoProducto * 0.18 + W * 0.05, ancho: W * 0.37, tamano: datos.producto.precio === null ? W * 0.045 : W * 0.075, color: c.sobreAcento, alinear: 'center', pastilla: c.acento,
    }),
    // Debajo del producto, a todo el ancho, para que no tape la foto.
    texto(datos, 'llamado', 'Llamado a la acción', textoDeLlamado(datos), {
      x: margen, y: abajo - alto * 0.185, ancho: W - margen * 2, tamano: W * 0.04, color: c.sobrePrimario, alinear: 'center', mayusculas: true, peso: 800,
    }),
    ...pie(datos, m, abajo - alto * 0.1, { fondo: c.acento, tinta: c.sobreAcento }, W * 0.034),
  ];
}

function columna(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer): Capa[] {
  const { W, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.07;
  const anchoTexto = W * 0.46;
  const tituloTam = tamanoDeTitulo(datos.producto.nombre, anchoTexto, W * 0.085);
  const yTitulo = arriba + alto * 0.2;
  const yDetalles = yTitulo + tituloTam * 2.6;
  const capas: Capa[] = [
    fondo('degradado', [c.fondo, mezclar(c.fondo, c.secundario, 0.6)]),
    forma('rectangulo', W * 0.5, arriba, W * 0.5, alto, c.primario, 1, 'Panel de color'),
    forma('circulo', W * 0.52, arriba + alto * 0.2, W * 0.46, W * 0.46, c.acento, 0.45, 'Círculo'),
    logo(margen, arriba + alto * 0.04, W * 0.12, datos),
    texto(datos, 'negocio', 'Nombre del negocio', datos.negocio.nombre, {
      x: margen + W * 0.14, y: arriba + alto * 0.04 + W * 0.035, ancho: W * 0.28, tamano: W * 0.032, color: c.sobreFondo,
    }),
    texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
      x: margen, y: yTitulo, ancho: anchoTexto - margen * 0.5, tamano: tituloTam, color: c.sobreFondo,
    }),
  ];
  if (datos.producto.caracteristicas.length > 0) {
    capas.push(texto(datos, 'detalles', 'Características', detalles(datos), {
      x: margen, y: yDetalles, ancho: anchoTexto - margen * 0.5, tamano: W * 0.03, color: c.sobreFondo, peso: 400,
    }));
  }
  capas.push(
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: margen, y: arriba + alto * 0.62, ancho: anchoTexto - margen, tamano: datos.producto.precio === null ? W * 0.045 : W * 0.07, color: c.sobreAcento, pastilla: c.acento,
    }),
    texto(datos, 'llamado', 'Llamado a la acción', textoDeLlamado(datos), {
      x: margen, y: arriba + alto * 0.74, ancho: anchoTexto - margen * 0.5, tamano: W * 0.034, color: c.sobreFondo, mayusculas: true,
    }),
    producto(W * 0.5, arriba + alto * 0.08, W * 0.48, alto * 0.78),
    ...redes(datos, W * 0.56, abajo - alto * 0.07, W * 0.04, c.sobrePrimario, c.primario),
  );
  // El contacto y la dirección, uno debajo del otro en la columna de los datos.
  const contacto = textoDeContactoPrincipal(datos);
  const direccion = datos.contacto.direccion?.trim() ?? '';
  let yPie = abajo - alto * (direccion && contacto ? 0.15 : 0.09);
  for (const [rol, nombre, valor] of [['contacto', 'Contacto', contacto], ['direccion', 'Dirección', direccion]] as const) {
    if (!valor) continue;
    capas.push(texto(datos, rol, nombre, valor, {
      x: margen, y: yPie, ancho: anchoTexto - margen * 0.5, tamano: W * 0.028, color: c.sobrePrimario, pastilla: c.primario, mayusculas: rol === 'direccion',
    }));
    yPie += W * 0.065;
  }
  return capas;
}

function banda(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer): Capa[] {
  const { W, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.06;
  const tituloTam = tamanoDeTitulo(datos.producto.nombre, W - margen * 2 - W * 0.16, W * 0.095);
  const yBanda = abajo - alto * 0.24;
  return [
    fondo('solido', [c.primario, c.primario]),
    forma('ondas', margen, arriba + alto * 0.36, W * 0.2, W * 0.08, c.sobrePrimario, 0.5, 'Ondas'),
    forma('circulo', W * 0.2, arriba + alto * 0.3, W * 0.6, W * 0.6, c.acento, 0.3, 'Círculo'),
    logo(margen, arriba + alto * 0.04, W * 0.12, datos),
    texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
      x: margen + W * 0.15, y: arriba + alto * 0.05, ancho: W - margen * 2 - W * 0.15, tamano: tituloTam, color: c.sobrePrimario, mayusculas: true,
    }),
    producto(W * 0.06, arriba + alto * 0.24, W * 0.88, yBanda - (arriba + alto * 0.24) - alto * 0.02),
    forma('rectangulo', 0, yBanda, W, abajo - yBanda + (m.H - abajo), c.fondo, 1, 'Franja de abajo'),
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: margen, y: yBanda + alto * 0.03, ancho: W * 0.4, tamano: datos.producto.precio === null ? W * 0.045 : W * 0.075, color: c.sobreAcento, pastilla: c.acento,
    }),
    texto(datos, 'llamado', 'Llamado a la acción', textoDeLlamado(datos), {
      x: W * 0.5, y: yBanda + alto * 0.045, ancho: W * 0.44, tamano: W * 0.036, color: c.sobreFondo, alinear: 'right', mayusculas: true,
    }),
    ...pie(datos, m, abajo - alto * 0.09, { fondo: c.primario, tinta: c.sobrePrimario }, W * 0.03),
  ];
}

function foto(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer): Capa[] {
  const { W, H, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.06;
  const tituloTam = tamanoDeTitulo(datos.producto.nombre, W - margen * 2, W * 0.09);
  return [
    fondo('foto', [c.primario, c.primario], 0.0),
    forma('rectangulo', 0, abajo - alto * 0.47, W, alto * 0.47 + (H - abajo), c.primario, 0.88, 'Velo de la marca'),
    forma('rectangulo', 0, 0, W, arriba + alto * 0.16, c.primario, 0.75, 'Franja de arriba'),
    logo(margen, arriba + alto * 0.025, W * 0.11, datos),
    texto(datos, 'negocio', 'Nombre del negocio', datos.negocio.nombre, {
      x: margen + W * 0.13, y: arriba + alto * 0.045, ancho: W * 0.45, tamano: W * 0.04, color: c.sobrePrimario,
    }),
    ...redes(datos, W - margen - W * 0.3, arriba + alto * 0.05, W * 0.04, c.sobrePrimario, c.primario),
    texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
      x: margen, y: abajo - alto * 0.44, ancho: W - margen * 2, tamano: tituloTam, color: c.sobrePrimario, mayusculas: true,
    }),
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: margen, y: abajo - alto * 0.235, ancho: W * 0.42, tamano: datos.producto.precio === null ? W * 0.045 : W * 0.07, color: c.sobreAcento, pastilla: c.acento,
    }),
    texto(datos, 'llamado', 'Llamado a la acción', textoDeLlamado(datos), {
      x: W * 0.5, y: abajo - alto * 0.215, ancho: W * 0.44, tamano: W * 0.032, color: c.sobrePrimario, alinear: 'right', mayusculas: true, peso: 800,
    }),
    ...pie(datos, m, abajo - alto * 0.09, { fondo: c.fondo, tinta: c.sobreFondo }, W * 0.03),
  ];
}

function limpio(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer): Capa[] {
  const { W, H, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.08;
  const tituloTam = tamanoDeTitulo(datos.producto.nombre, W - margen * 2, W * 0.075);
  return [
    fondo('solido', [c.fondo, c.fondo]),
    forma('rectangulo', W * 0.035, H * 0.025, W * 0.93, H * 0.95, c.primario, 0.9, 'Marco'),
    forma('rectangulo', W * 0.045, H * 0.033, W * 0.91, H * 0.934, c.fondo, 1, 'Fondo del marco'),
    logo(W / 2 - W * 0.06, arriba + alto * 0.05, W * 0.12, datos),
    texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
      x: margen, y: arriba + alto * 0.2, ancho: W - margen * 2, tamano: tituloTam, color: c.sobreFondo, alinear: 'center',
    }),
    producto(W * 0.18, arriba + alto * 0.2 + tituloTam * 2.6, W * 0.64, abajo - alto * 0.25 - (arriba + alto * 0.2 + tituloTam * 2.6)),
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: W * 0.3, y: abajo - alto * 0.22, ancho: W * 0.4, tamano: datos.producto.precio === null ? W * 0.04 : W * 0.06, color: c.sobreAcento, pastilla: c.acento, alinear: 'center',
    }),
    ...pie(datos, m, abajo - alto * 0.11, { fondo: c.primario, tinta: c.sobrePrimario }, W * 0.028),
  ];
}

/** La imagen de perfil: igual que la cuadrada del catálogo, pero cada parte es una capa. */
function perfil(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer, cual: FondoDeMarca): Capa[] {
  const { W, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.07;
  const diseno = disenoDeRecorte(cual, datos.marca);
  const tinta = diseno.textoDeAbajo;
  const [pastilla, sobrePastilla] = cual === 'color' ? [c.primario, c.sobrePrimario] : [c.acento, c.sobreAcento];
  const tituloTam = Math.min(W * 0.06, tamanoDeTitulo(datos.producto.nombre, W * 0.56, W * 0.06));
  return [
    fondoDeMarca(cual, c),
    producto(W * 0.1, arriba + alto * 0.07, W * 0.8, alto * 0.66),
    { ...logo(W - margen - W * 0.11, arriba + alto * 0.04, W * 0.11, datos), visible: false },
    ...redes(datos, margen, arriba + alto * 0.05, W * 0.038, tinta, diseno.colorDeAbajo).map((r) => ({ ...r, visible: false })),
    texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
      x: margen, y: abajo - alto * 0.05 - tituloTam * 2.3, ancho: W * 0.56, tamano: tituloTam, color: tinta, peso: 700,
    }),
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: W * 0.64, y: abajo - alto * 0.05 - W * 0.075, ancho: W * 0.29, tamano: datos.producto.precio === null ? W * 0.034 : W * 0.05, color: sobrePastilla, pastilla, alinear: 'right',
    }),
    // El contacto y la dirección quedan como capas ocultas, para mostrarlas desde la lista de capas.
    ...pie(datos, m, arriba + alto * 0.04 + W * 0.13, { fondo: c.primario, tinta: c.sobrePrimario }, W * 0.028).map((capa) => ({ ...capa, visible: false })),
  ];
}

/** La ficha del catálogo: el producto arriba, sobre el fondo de la marca, y sus datos abajo. */
function catalogo(datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer, cual: FondoDeMarca): Capa[] {
  const { W, H, arriba, abajo } = m;
  const alto = abajo - arriba;
  const margen = W * 0.07;
  const yPanel = arriba + alto * 0.58;
  const tituloTam = tamanoDeTitulo(datos.producto.nombre, W - margen * 2, W * 0.075);
  const capas: Capa[] = [
    fondoDeMarca(cual, c),
    forma('rectangulo', 0, yPanel, W, H - yPanel, c.fondo, 1, 'Panel de datos'),
    forma('rectangulo', margen, yPanel, W * 0.16, W * 0.012, c.acento, 1, 'Línea de acento'),
    logo(margen, arriba + alto * 0.03, W * 0.1, datos),
    texto(datos, 'negocio', 'Nombre del negocio', datos.negocio.nombre, {
      x: margen + W * 0.12, y: arriba + alto * 0.03 + W * 0.03, ancho: W * 0.5, tamano: W * 0.032, color: disenoDeRecorte(cual, datos.marca).textoDeAbajo,
    }),
    producto(W * 0.12, arriba + alto * 0.1, W * 0.76, yPanel - (arriba + alto * 0.1) - alto * 0.02),
  ];
  if (datos.producto.categoria?.trim()) {
    capas.push(texto(datos, 'etiqueta', 'Sección', datos.producto.categoria.trim(), {
      x: W - margen - W * 0.34, y: arriba + alto * 0.035 + W * 0.02, ancho: W * 0.34, tamano: W * 0.026, color: c.sobrePrimario, pastilla: c.primario, alinear: 'right', mayusculas: true, peso: 700,
    }));
  }
  capas.push(texto(datos, 'titulo', 'Nombre del producto', datos.producto.nombre, {
    x: margen, y: yPanel + alto * 0.035, ancho: W - margen * 2, tamano: tituloTam, color: c.sobreFondo,
  }));
  const yDetalles = yPanel + alto * 0.035 + tituloTam * 2.4;
  if (datos.producto.caracteristicas.length > 0) {
    capas.push(texto(datos, 'detalles', 'Características', detalles(datos), {
      x: margen, y: yDetalles, ancho: W * 0.56, tamano: W * 0.03, color: c.sobreFondo, peso: 400,
    }));
  }
  capas.push(
    texto(datos, 'precio', 'Precio', textoDePrecio(datos), {
      x: W * 0.62, y: yDetalles, ancho: W * 0.31, tamano: datos.producto.precio === null ? W * 0.038 : W * 0.06, color: c.sobreAcento, pastilla: c.acento, alinear: 'right',
    }),
    ...pie(datos, m, abajo - alto * 0.08, { fondo: c.primario, tinta: c.sobrePrimario }, W * 0.028),
  );
  return capas;
}

const ARMAR: Record<IdDePlantilla, (datos: DatosDelFlyer, m: Medidas, c: ColoresDelFlyer, cual: FondoDeMarca) => Capa[]> = { vitrina, columna, banda, foto, limpio, perfil, catalogo };

/**
 * Un diseño nuevo, con todos los datos del negocio y del producto puestos. Con
 * conFondo (la imagen todavía tiene su fondo), el producto va enmarcado como
 * una foto en vez de flotar con sombra.
 */
export function armarDiseno(plantilla: IdDePlantilla, formato: FormatoDeFlyer, datos: DatosDelFlyer, opciones: { conFondo?: boolean; fondoDeMarca?: FondoDeMarca } = {}): DisenoDeFlyer {
  const c = coloresDelFlyer(datos.marca);
  const m = medidas(formato);
  let capas = ARMAR[plantilla](datos, m, c, opciones.fondoDeMarca ?? 'formas');
  if (opciones.conFondo) capas = capas.map((capa) => (capa.tipo === 'producto' && !capa.marco ? { ...capa, marco: c.fondo, sombra: false } : capa));
  const caja = capas.find((capa): capa is CapaProducto => capa.tipo === 'producto');
  if (datos.producto.ilustrativa) {
    // US-CRE-16: si la foto es de la marca que lo fabrica, el flyer lo dice, como las demás piezas.
    const [x, y, ancho] = caja && plantilla !== 'foto'
      ? [caja.x + caja.ancho - m.W * 0.3, caja.y + caja.alto - m.W * 0.05, m.W * 0.3]
      : [m.W * 0.64, m.arriba + (m.abajo - m.arriba) * 0.5, m.W * 0.3];
    capas.push(texto(datos, 'aviso', 'Aviso de imagen ilustrativa', 'Imagen ilustrativa', {
      x, y, ancho, tamano: m.W * 0.02, color: '#FFFFFF', pastilla: 'rgba(0,0,0,0.62)', alinear: 'right', peso: 600, fuente: datos.marca.tipografias.cuerpo,
    }));
  }
  const uso: Uso = plantilla === 'perfil' ? 'perfil' : plantilla === 'catalogo' ? 'catalogo' : 'flyer';
  return { version: 1, formato, plantilla, ...(uso === 'flyer' ? {} : { uso }), capas: capas.map(redondear) };
}

/** El diseño con el que arranca un uso que no es flyer. */
export function disenoDelUso(uso: Exclude<Uso, 'flyer'>, datos: DatosDelFlyer, opciones: { conFondo?: boolean; fondoDeMarca?: FondoDeMarca } = {}): DisenoDeFlyer {
  return armarDiseno(PLANTILLA_DEL_USO[uso], FORMATO_DEL_USO[uso], datos, opciones);
}

/** Para qué sale un diseño (los guardados antes de los usos son flyers). */
export const usoDe = (diseno: Pick<DisenoDeFlyer, 'uso'>): Uso => diseno.uso ?? 'flyer';

/** Las medidas en enteros, para que el diseño guardado sea corto y se compare fácil. */
function redondear<T extends Capa>(capa: T): T {
  const copia = { ...capa } as Record<string, unknown>;
  for (const clave of ['x', 'y', 'ancho', 'alto', 'lado', 'tamano']) {
    if (typeof copia[clave] === 'number') copia[clave] = Math.round(copia[clave] as number);
  }
  return copia as T;
}

export interface Sugerencia {
  plantilla: IdDePlantilla;
  nombre: string;
  /** Por qué la varita la propone para este producto. */
  motivo: string;
  diseno: DisenoDeFlyer;
}

/**
 * La varita: 3 diseños para la forma del producto. Un producto alto va en
 * columna, uno ancho a lo largo de una banda, y uno parejo en vitrina. Si la
 * imagen todavía tiene su fondo, primero va el diseño que la usa completa.
 */
/** Cuánto tapa como máximo el color de la marca a una escena con IA en la plantilla Foto. */
const VELOS_SOBRE_LA_ESCENA: Record<string, number> = { 'Velo de la marca': 0.6, 'Franja de arriba': 0.45 };

/**
 * Una escena con IA es una imagen terminada, con su propio ambiente: va de
 * borde a borde, sin marco ni sombra, y en la plantilla Foto el color de la
 * marca la tapa menos para que se luzca.
 */
export function conEscena(diseno: DisenoDeFlyer): DisenoDeFlyer {
  return {
    ...diseno,
    capas: diseno.capas.map((capa) => {
      if (capa.tipo === 'producto') return { ...capa, marco: null, sombra: false, relleno: true };
      const tope = capa.tipo === 'forma' && diseno.plantilla === 'foto' ? VELOS_SOBRE_LA_ESCENA[capa.nombre] : undefined;
      return tope === undefined || capa.tipo !== 'forma' ? capa : { ...capa, opacidad: Math.min(capa.opacidad, tope) };
    }),
  };
}

/** De vuelta a una foto: el producto deja de llenar su caja. */
export function sinEscena(capa: CapaProducto): CapaProducto {
  const { relleno: _relleno, ...resto } = capa;
  return resto;
}

const MOTIVOS_CON_ESCENA: Record<(typeof PLANTILLAS_DE_FLYER)[number], string> = {
  foto: 'Tu escena con IA va de borde a borde, con tu marca encima.',
  vitrina: 'Tu escena al centro, grande y sin marco.',
  columna: 'Tu escena a un lado y los datos al otro, sin marco.',
  banda: 'Tu escena a lo ancho y el precio en la franja, sin marco.',
  limpio: 'Una opción sobria, con tu escena sin marco.',
};

export function sugerirDisenos(forma: FormaDelProducto, formato: FormatoDeFlyer, datos: DatosDelFlyer, opciones: { conFondo: boolean; escena?: boolean }): Sugerencia[] {
  const orden: Record<FormaDelProducto, (typeof PLANTILLAS_DE_FLYER)[number][]> = {
    vertical: ['columna', 'vitrina', 'limpio'],
    horizontal: ['banda', 'vitrina', 'limpio'],
    cuadrado: ['vitrina', 'limpio', 'columna'],
  };
  const lista = opciones.escena
    ? ['foto' as const, ...orden[forma].filter((p) => p !== 'limpio').slice(0, 2)]
    : opciones.conFondo ? ['foto' as const, ...orden[forma].filter((p) => p !== 'limpio').slice(0, 1), 'limpio' as const] : orden[forma];
  const motivos: Record<(typeof PLANTILLAS_DE_FLYER)[number], string> = {
    columna: 'Tu producto es alto: a un lado luce entero y deja espacio para los datos.',
    banda: 'Tu producto es ancho: a lo largo se ve grande y el precio va en la franja.',
    vitrina: forma === 'cuadrado' ? 'Tu producto es parejo: al centro llama la atención.' : 'El producto al centro, como en una vitrina.',
    foto: 'Tu imagen todavía tiene su fondo: la usamos completa y le ponemos tu marca encima.',
    limpio: 'Una opción sobria, con el producto enmarcado.',
  };
  return lista.map((plantilla) => ({
    plantilla,
    nombre: PLANTILLA[plantilla].nombre,
    motivo: opciones.escena ? MOTIVOS_CON_ESCENA[plantilla] : motivos[plantilla],
    diseno: opciones.escena
      ? conEscena(armarDiseno(plantilla, formato, datos, { conFondo: true }))
      : armarDiseno(plantilla, formato, datos, { conFondo: opciones.conFondo }),
  }));
}

// ---------------------------------------------------------------------------
// Cambios del dueño

export const TAMANO_MINIMO_DE_TEXTO = 14;
export const TAMANO_MAXIMO_DE_TEXTO = 260;

export function cambiarCapa(diseno: DisenoDeFlyer, id: string, cambio: Partial<Capa>): DisenoDeFlyer {
  return { ...diseno, capas: diseno.capas.map((c) => (c.id === id ? acotar({ ...c, ...cambio } as Capa, diseno.formato) : c)) };
}

/** Que nada se pierda fuera del flyer: al menos un cuarto de la capa queda adentro. */
export function acotar(capa: Capa, formato: FormatoDeFlyer): Capa {
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[formato];
  const limitar = (n: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0)));
  switch (capa.tipo) {
    case 'fondo':
      return { ...capa, velo: Math.min(1, Math.max(0, capa.velo)) };
    case 'texto': {
      const ancho = limitar(capa.ancho, 80, W * 1.5);
      return { ...capa, ancho, tamano: limitar(capa.tamano, TAMANO_MINIMO_DE_TEXTO, TAMANO_MAXIMO_DE_TEXTO), x: limitar(capa.x, -ancho * 0.75, W - ancho * 0.25), y: limitar(capa.y, -capa.tamano, H - capa.tamano * 0.5) };
    }
    case 'logo': {
      const lado = limitar(capa.lado, 40, W);
      return { ...capa, lado, x: limitar(capa.x, -lado * 0.75, W - lado * 0.25), y: limitar(capa.y, -lado * 0.75, H - lado * 0.25) };
    }
    case 'redes': {
      const tamano = limitar(capa.tamano, 20, 160);
      return { ...capa, tamano, x: limitar(capa.x, -tamano * 4, W - tamano), y: limitar(capa.y, -tamano, H - tamano * 0.5) };
    }
    default: {
      const ancho = limitar(capa.ancho, 30, W * 3);
      const alto = limitar(capa.alto, 30, H * 3);
      return { ...capa, ancho, alto, x: limitar(capa.x, -ancho * 0.75, W - ancho * 0.25), y: limitar(capa.y, -alto * 0.75, H - alto * 0.25) } as Capa;
    }
  }
}

/** Corre una capa; el fondo no se mueve. */
export function moverCapa(diseno: DisenoDeFlyer, id: string, dx: number, dy: number): DisenoDeFlyer {
  const capa = diseno.capas.find((c) => c.id === id);
  if (!capa || capa.tipo === 'fondo') return diseno;
  return cambiarCapa(diseno, id, { x: capa.x + dx, y: capa.y + dy } as Partial<Capa>);
}

/** Agranda o achica una capa desde su esquina de arriba a la izquierda. */
export function escalarCapa(diseno: DisenoDeFlyer, id: string, factor: number): DisenoDeFlyer {
  const capa = diseno.capas.find((c) => c.id === id);
  if (!capa || capa.tipo === 'fondo' || !(factor > 0)) return diseno;
  switch (capa.tipo) {
    case 'texto':
      return cambiarCapa(diseno, id, { tamano: capa.tamano * factor, ancho: capa.ancho * factor });
    case 'logo':
      return cambiarCapa(diseno, id, { lado: capa.lado * factor });
    case 'redes':
      return cambiarCapa(diseno, id, { tamano: capa.tamano * factor });
    default:
      return cambiarCapa(diseno, id, { ancho: capa.ancho * factor, alto: capa.alto * factor });
  }
}

/** Sube (+1) o baja (-1) una capa un lugar. El fondo queda siempre abajo. */
export function reordenarCapa(diseno: DisenoDeFlyer, id: string, direccion: 1 | -1): DisenoDeFlyer {
  const i = diseno.capas.findIndex((c) => c.id === id);
  const j = i + direccion;
  if (i < 0 || j < 0 || j >= diseno.capas.length) return diseno;
  if (diseno.capas[i]!.tipo === 'fondo' || diseno.capas[j]!.tipo === 'fondo') return diseno;
  const capas = [...diseno.capas];
  [capas[i], capas[j]] = [capas[j]!, capas[i]!];
  return { ...diseno, capas };
}

export function quitarCapa(diseno: DisenoDeFlyer, id: string): DisenoDeFlyer {
  return { ...diseno, capas: diseno.capas.filter((c) => c.id !== id || c.tipo === 'fondo') };
}

/** El fondo de marca que usa el diseño, si su fondo es uno de ellos. */
export function fondoDeMarcaDe(diseno: Pick<DisenoDeFlyer, 'capas'>): FondoDeMarca | undefined {
  const capa = diseno.capas.find((c): c is CapaFondo => c.tipo === 'fondo');
  return capa?.estilo === 'marca' ? capa.fondoDeMarca : undefined;
}

/**
 * Deja el logo a la vista. Si el diseño no tenía capa de logo (el negocio no
 * tenía uno), la pone donde la pone su plantilla, sin tocar lo demás.
 */
export function asegurarLogo(diseno: DisenoDeFlyer, datos: DatosDelFlyer): DisenoDeFlyer {
  const actual = diseno.capas.find((c) => c.tipo === 'logo');
  if (actual) return actual.visible ? diseno : cambiarCapa(diseno, actual.id, { visible: true });
  const conLogo = armarDiseno(diseno.plantilla, diseno.formato, { ...datos, negocio: { ...datos.negocio, tieneLogo: true } });
  const logo = conLogo.capas.find((c) => c.tipo === 'logo');
  if (!logo) return diseno;
  const id = diseno.capas.some((c) => c.id === logo.id) ? `${logo.id}-${diseno.capas.length}` : logo.id;
  return { ...diseno, capas: [...diseno.capas, { ...logo, id, visible: true }] };
}

/** Un texto nuevo al centro, con la fuente del cuerpo de la marca. */
export function agregarTexto(diseno: DisenoDeFlyer, datos: Pick<DatosDelFlyer, 'marca'>, valor = 'Tu texto'): { diseno: DisenoDeFlyer; id: string } {
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[diseno.formato];
  const c = coloresDelFlyer(datos.marca);
  const capa: CapaTexto = {
    id: nuevoId('libre'), tipo: 'texto', rol: 'libre', nombre: 'Texto', visible: true, texto: valor,
    x: Math.round(W * 0.2), y: Math.round(H * 0.45), ancho: Math.round(W * 0.6), tamano: Math.round(W * 0.05),
    color: c.sobreAcento, fuente: datos.marca.tipografias.cuerpo, peso: 700, alinear: 'center', mayusculas: false, pastilla: c.acento,
  };
  return { diseno: { ...diseno, capas: [...diseno.capas, capa] }, id: capa.id };
}

/**
 * Lleva un diseño a otra medida: las capas se corren en proporción al alto,
 * para no perder lo que el dueño ya cambió.
 */
export function cambiarFormato(diseno: DisenoDeFlyer, formato: FormatoDeFlyer): DisenoDeFlyer {
  if (diseno.formato === formato) return diseno;
  const [antes, despues] = [medidas(diseno.formato), medidas(formato)];
  const y = (v: number) => despues.arriba + ((v - antes.arriba) / (antes.abajo - antes.arriba)) * (despues.abajo - despues.arriba);
  const escalaY = (despues.abajo - despues.arriba) / (antes.abajo - antes.arriba);
  const capas = diseno.capas.map((capa) => {
    if (capa.tipo === 'fondo') return capa;
    if (capa.tipo === 'forma' || capa.tipo === 'producto') {
      // Las formas a lo ancho de todo el flyer (franjas, marcos) se estiran; el resto conserva su proporción.
      const estirar = capa.tipo === 'forma' && capa.figura === 'rectangulo';
      const alto = estirar ? capa.alto * (despues.H / antes.H) : capa.tipo === 'producto' ? capa.alto * Math.min(escalaY, 1.4) : capa.alto;
      return acotar({ ...capa, y: estirar ? capa.y * (despues.H / antes.H) : y(capa.y), alto }, formato);
    }
    return acotar({ ...capa, y: y(capa.y) } as Capa, formato);
  });
  return { ...diseno, formato, capas };
}

/** Pone otra vez los datos del negocio en los textos que salen de ellos (por ejemplo, si cambió el precio). */
export function textosDeLosDatos(datos: DatosDelFlyer): Partial<Record<RolDeTexto, string>> {
  return {
    titulo: datos.producto.nombre,
    precio: textoDePrecio(datos),
    llamado: textoDeLlamado(datos),
    detalles: detalles(datos),
    contacto: textoDeContactoPrincipal(datos),
    direccion: datos.contacto.direccion?.trim() ?? '',
    negocio: datos.negocio.nombre,
  };
}

/**
 * "Poner otra vez los datos del negocio": los textos que salen de los datos se
 * actualizan, y los que faltan (por ejemplo, la dirección que el dueño acaba
 * de agregar) se suman donde los pone la plantilla.
 */
export function ponerDatos(diseno: DisenoDeFlyer, datos: DatosDelFlyer, opciones: { conFondo?: boolean; fondoDeMarca?: FondoDeMarca } = {}): DisenoDeFlyer {
  const valores = textosDeLosDatos(datos);
  let capas = diseno.capas.map((c) => (c.tipo === 'texto' && valores[c.rol] !== undefined ? { ...c, texto: valores[c.rol]! } : c));
  const nuevos = textosDe(armarDiseno(diseno.plantilla, diseno.formato, datos, opciones).capas);
  const tiene = (rol: RolDeTexto) => capas.some((c) => c.tipo === 'texto' && c.rol === rol);
  // El contacto y la dirección se reparten el pie: si llega uno nuevo, los 2 se vuelven a acomodar.
  const pie = new Set<RolDeTexto>(['contacto', 'direccion']);
  if (nuevos.some((c) => pie.has(c.rol) && !tiene(c.rol))) capas = capas.filter((c) => !(c.tipo === 'texto' && pie.has(c.rol)));
  const faltan = nuevos.filter((c) => c.rol !== 'libre' && c.rol !== 'aviso' && !tiene(c.rol) && c.texto.trim());
  return { ...diseno, capas: [...capas, ...faltan] };
}

const textosDe = (capas: Capa[]) => capas.filter((c): c is CapaTexto => c.tipo === 'texto');

// ---------------------------------------------------------------------------
// Guardar el diseño en el navegador

/** Dónde se guarda cada diseño en el navegador. El flyer conserva la clave de siempre. */
export function claveDeFlyer(negocioId: string, productoId: string, uso: Uso = 'flyer'): string {
  return `crearticulo:${uso === 'flyer' ? 'flyer' : uso}:${negocioId}:${productoId}`;
}

/** Lee un diseño guardado; si está dañado o es de otra versión, null. */
export function leerDiseno(texto: string | null): DisenoDeFlyer | null {
  if (!texto) return null;
  try {
    const valor = JSON.parse(texto) as Partial<DisenoDeFlyer>;
    if (valor.version !== 1 || !FORMATOS_DE_FLYER.includes(valor.formato as FormatoDeFlyer) || !PLANTILLAS.includes(valor.plantilla as IdDePlantilla)) return null;
    if (!Array.isArray(valor.capas) || !valor.capas.some((c) => c?.tipo === 'fondo')) return null;
    if (valor.uso !== undefined && !USOS.includes(valor.uso)) return null;
    return valor as DisenoDeFlyer;
  } catch {
    return null;
  }
}
