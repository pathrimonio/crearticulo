import { luminancia, PLANTILLAS_DE_REFERENCIA, RecetaDeFlyer, textoLegibleSobre } from '@crearticulo/agents';
import { mezclar } from '@crearticulo/templates';
import {
  armarDiseno,
  coloresDelFlyer,
  MEDIDA_DE_FLYER,
  tamanoDeTitulo,
  type Capa,
  type CapaForma,
  type CapaTexto,
  type DatosDelFlyer,
  type DisenoDeFlyer,
  type FormatoDeFlyer,
} from './diseno.ts';

/**
 * Referencias de diseño para el flyer. Dos caminos llevan al mismo lugar, una
 * receta (RecetaDeFlyer): el dueño elige una de las referencias propias de su
 * rubro, o sube un flyer que le gusta y el modelo lo describe como receta.
 * Con la receta se arma un flyer por capas, siempre con los colores, las
 * fuentes y los datos del negocio. Las referencias de aquí son diseños propios
 * de Crearticulo: no copian el trabajo de otras empresas.
 */

export type Receta = Omit<RecetaDeFlyer, 'descripcion'> & { descripcion?: string };

export const FAMILIAS_DE_RUBRO = ['tecnologia', 'comida', 'reposteria', 'moda', 'belleza', 'hogar', 'salud', 'servicios', 'general'] as const;
export type FamiliaDeRubro = (typeof FAMILIAS_DE_RUBRO)[number];

const PALABRAS: [FamiliaDeRubro, RegExp][] = [
  ['reposteria', /reposter|pastel|torta|postre|dulce|panader|cupcake|galleta|helad/],
  ['comida', /comida|restaur|cevich|poller|pizz|hamburg|cafe|caf[eé]|jugo|bebida|men[uú]|cocina|sandwich|chifa|food|bodega|abarrote|licor/],
  ['tecnologia', /tecnolog|comput|celular|laptop|electr[oó]n|gamer|videojuego|placa|hardware|software|impres|accesorio.*(pc|celu)|c[aá]mara/],
  ['moda', /moda|ropa|boutique|zapat|calzado|textil|polo|vestid|joy|bisuter|cartera|accesorios de moda/],
  ['belleza', /belleza|sal[oó]n|spa|u[nñ]as|barber|maquill|cosm[eé]t|est[eé]tic|perfum|peluquer/],
  ['hogar', /hogar|mueble|ferreter|construc|decorac|colch|electrodom|pintur|jard[ií]n|limpieza/],
  ['salud', /salud|farmac|botica|cl[ií]nic|dental|odont|veterin|[oó]ptic|nutrici|gimnas|fitness|deporte/],
  ['servicios', /servicio|taller|mec[aá]nic|abogad|contab|consult|clases|academia|transporte|delivery|reparaci|fotograf|evento/],
];

/** La familia del rubro, por palabras del rubro y del producto. */
export function familiaDelRubro(...textos: (string | null | undefined)[]): FamiliaDeRubro {
  const t = textos.filter(Boolean).join(' ').toLocaleLowerCase('es-PE').normalize('NFD').replace(/[̀-ͯ]/g, '');
  for (const [familia, patron] of PALABRAS) if (patron.test(t)) return familia;
  return 'general';
}

export const NOMBRE_DE_FAMILIA: Record<FamiliaDeRubro, string> = {
  tecnologia: 'tecnología',
  comida: 'comida',
  reposteria: 'repostería',
  moda: 'moda',
  belleza: 'belleza',
  hogar: 'hogar y ferretería',
  salud: 'salud',
  servicios: 'servicios',
  general: 'tu negocio',
};

export interface Referencia {
  id: string;
  nombre: string;
  detalle: string;
  receta: Receta;
}

const caja = (x: number, y: number, ancho: number, alto: number) => ({ x, y, ancho, alto });

/** Las referencias propias, cada una pensada para unos rubros. */
export const REFERENCIAS: (Referencia & { para: FamiliaDeRubro[] })[] = [
  {
    id: 'oferta-oscura',
    nombre: 'Oferta oscura',
    detalle: 'Fondo oscuro, producto grande y el precio en una estrella de oferta.',
    para: ['tecnologia', 'hogar', 'servicios', 'general'],
    receta: {
      plantilla: 'vitrina',
      fondo: { tono: 'oscuro', estilo: 'radial' },
      posiciones: { titulo: caja(0.06, 0.15, 0.88, 0.14), producto: caja(0.06, 0.33, 0.62, 0.45), precio: caja(0.62, 0.46, 0.34, 0.16) },
      decoraciones: [
        { figura: 'diagonal', ...caja(0, 0.84, 1, 0.16) },
        { figura: 'puntos', ...caja(0.06, 0.32, 0.16, 0.1) },
      ],
      precio: 'estallido',
      letras: { titulo: 'condensada', mayusculas: true },
    },
  },
  {
    id: 'franja-gamer',
    nombre: 'Franja llamativa',
    detalle: 'El producto a lo ancho, una franja inclinada y el precio grande abajo.',
    para: ['tecnologia', 'moda', 'general'],
    receta: {
      plantilla: 'banda',
      fondo: { tono: 'oscuro', estilo: 'degradado' },
      posiciones: {},
      decoraciones: [{ figura: 'diagonal', ...caja(0, 0.18, 1, 0.3) }, { figura: 'ondas', ...caja(0.72, 0.6, 0.2, 0.07) }],
      precio: 'pastilla',
      letras: { titulo: 'condensada', mayusculas: true },
    },
  },
  {
    id: 'vitrina-color',
    nombre: 'Vitrina de color',
    detalle: 'El color de tu marca de fondo, círculos suaves y el precio en pastilla.',
    para: ['tecnologia', 'comida', 'reposteria', 'hogar', 'salud', 'general'],
    receta: {
      plantilla: 'vitrina',
      fondo: { tono: 'color', estilo: 'radial' },
      posiciones: {},
      decoraciones: [
        { figura: 'circulo', ...caja(0.62, 0.42, 0.62, 0.62) },
        { figura: 'circulo', ...caja(-0.18, 0.6, 0.45, 0.45) },
        { figura: 'puntos', ...caja(0.06, 0.36, 0.16, 0.1) },
        { figura: 'ondas', ...caja(0.76, 0.66, 0.18, 0.07) },
      ],
      precio: 'pastilla',
      letras: { titulo: 'gruesa', mayusculas: true },
    },
  },
  {
    id: 'menu-del-dia',
    nombre: 'Antojo del día',
    detalle: 'Fondo cálido, el plato al centro y el precio en una estrella para abrir el apetito.',
    para: ['comida', 'reposteria'],
    receta: {
      plantilla: 'vitrina',
      fondo: { tono: 'color', estilo: 'degradado' },
      posiciones: { titulo: caja(0.06, 0.16, 0.88, 0.12), producto: caja(0.1, 0.31, 0.7, 0.46), precio: caja(0.63, 0.58, 0.33, 0.16) },
      decoraciones: [{ figura: 'circulo', ...caja(0.12, 0.3, 0.66, 0.5) }, { figura: 'ondas', ...caja(0.74, 0.32, 0.2, 0.07) }],
      precio: 'estallido',
      letras: { titulo: 'redondeada', mayusculas: false },
    },
  },
  {
    id: 'suave-claro',
    nombre: 'Suave y claro',
    detalle: 'Fondo claro, mucho aire, marco fino y letras que respiran.',
    para: ['reposteria', 'belleza', 'moda', 'salud', 'servicios'],
    receta: {
      plantilla: 'limpio',
      fondo: { tono: 'claro', estilo: 'solido' },
      posiciones: {},
      decoraciones: [{ figura: 'circulo', ...caja(0.7, -0.08, 0.4, 0.4) }, { figura: 'circulo', ...caja(-0.12, 0.72, 0.36, 0.36) }],
      precio: 'pastilla',
      letras: { titulo: 'serif', mayusculas: false },
    },
  },
  {
    id: 'editorial',
    nombre: 'Editorial',
    detalle: 'Columna de datos a un lado y el producto al otro, como una revista.',
    para: ['moda', 'belleza', 'hogar', 'servicios', 'tecnologia'],
    receta: {
      plantilla: 'columna',
      fondo: { tono: 'claro', estilo: 'degradado' },
      posiciones: {},
      decoraciones: [],
      precio: 'texto',
      letras: { titulo: 'serif', mayusculas: false },
    },
  },
  {
    id: 'foto-protagonista',
    nombre: 'Foto protagonista',
    detalle: 'Tu foto a todo el flyer, con una franja de la marca para los datos.',
    para: ['comida', 'moda', 'belleza', 'servicios', 'hogar', 'general'],
    receta: {
      plantilla: 'foto',
      fondo: { tono: 'color', estilo: 'solido' },
      posiciones: {},
      decoraciones: [],
      precio: 'pastilla',
      letras: { titulo: 'condensada', mayusculas: true },
    },
  },
];

/** Las referencias para el rubro: primero las pensadas para él, después las demás. */
export function referenciasDelRubro(familia: FamiliaDeRubro, cuantas = 4): Referencia[] {
  const propias = REFERENCIAS.filter((r) => r.para.includes(familia));
  const resto = REFERENCIAS.filter((r) => !r.para.includes(familia));
  return [...propias, ...resto].slice(0, cuantas).map(({ para: _para, ...r }) => r);
}

/** Fuentes que se parecen a cada tipo de letra de una referencia. Solo se sugieren: el flyer sigue con las de la marca. */
export const FUENTES_PARECIDAS: Record<RecetaDeFlyer['letras']['titulo'], string[]> = {
  condensada: ['Bebas Neue', 'Oswald'],
  gruesa: ['Montserrat', 'Poppins', 'Abril Fatface'],
  manuscrita: ['Pacifico', 'Caveat'],
  serif: ['DM Serif Display', 'Playfair Display', 'Fraunces'],
  redondeada: ['Nunito', 'Poppins'],
};

export interface FlyerDesdeReceta {
  diseno: DisenoDeFlyer;
  /** Lo que el dueño puede querer saber: por ejemplo, que la letra de la referencia no es la de su marca. */
  notas: string[];
}

/** Formas de la plantilla que sostienen el diseño (paneles, franjas, marcos): no son adornos. */
const ESTRUCTURA = new Set(['Panel de color', 'Franja de abajo', 'Marco', 'Fondo del marco', 'Velo de la marca', 'Franja de arriba']);

function anchoDeTextoAproximado(texto: string, tamano: number): number {
  return texto.length * tamano * 0.56;
}

/**
 * Arma un flyer con la composición de la receta y la marca del negocio.
 * conFondo: la imagen del producto todavía tiene su fondo (va enmarcada).
 */
export function disenoDesdeReceta(receta: Receta, formato: FormatoDeFlyer, datos: DatosDelFlyer, opciones: { conFondo?: boolean } = {}): FlyerDesdeReceta {
  const base = armarDiseno(receta.plantilla, formato, datos, opciones);
  const c = coloresDelFlyer(datos.marca);
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[formato];
  // En una historia, la referencia se lleva a la parte que se ve (sin el 14 % de arriba ni el 20 % de abajo).
  const [arriba, abajo] = formato === 'historia' ? [H * 0.14, H * 0.8] : [0, H];
  const aX = (f: number) => Math.round(f * W);
  const aY = (f: number) => Math.round(arriba + f * (abajo - arriba));
  const aAlto = (f: number) => Math.round(f * (abajo - arriba));
  const notas: string[] = [];

  let capas: Capa[] = base.capas.map((capa) => ({ ...capa }) as Capa);

  // 1. El fondo con el tono de la referencia y los colores de la marca.
  const oscuro = mezclar(c.texto, '#000000', 0.35);
  const coloresDeFondo: Record<Receta['fondo']['tono'], [string, string]> = {
    claro: [c.fondo, mezclar(c.fondo, c.secundario, 0.18)],
    oscuro: [oscuro, mezclar(oscuro, c.primario, 0.3)],
    color: [c.primario, mezclar(c.primario, c.acento, 0.35)],
  };
  capas = capas.map((capa) => {
    if (capa.tipo !== 'fondo' || capa.estilo === 'foto') return capa;
    const [a, b] = coloresDeFondo[receta.fondo.tono];
    const estilo = receta.fondo.estilo;
    return { ...capa, estilo, colores: estilo === 'radial' ? [mezclar(b, '#FFFFFF', receta.fondo.tono === 'oscuro' ? 0.08 : 0.2), a] : [a, b] };
  });
  if (receta.plantilla === 'foto') {
    capas = capas.map((capa) => capa.tipo === 'forma' && capa.nombre === 'Velo de la marca' && receta.fondo.tono === 'oscuro' ? { ...capa, color: oscuro } : capa);
  }

  // 2. Los adornos de la referencia, en los colores de la marca, encima del fondo.
  capas = capas.filter((capa) => !(capa.tipo === 'forma' && !ESTRUCTURA.has(capa.nombre)));
  // Encima del fondo y de los paneles o marcos de la plantilla, debajo de todo lo demás.
  const dondeVan = capas.findIndex((capa) => capa.tipo !== 'fondo' && !(capa.tipo === 'forma' && ESTRUCTURA.has(capa.nombre)));
  const tonos = receta.fondo.tono === 'claro' ? [c.acento, c.primario, c.secundario] : [c.acento, c.secundario, c.fondo];
  const NOMBRE_DE_FIGURA: Record<CapaForma['figura'], string> = {
    circulo: 'Círculo', rectangulo: 'Rectángulo', puntos: 'Puntos', ondas: 'Ondas', estallido: 'Estrella', diagonal: 'Franja inclinada',
  };
  const OPACIDAD: Record<CapaForma['figura'], number> = { circulo: 0.32, rectangulo: 0.85, puntos: 0.6, ondas: 0.75, estallido: 0.9, diagonal: 0.85 };
  const adornos: CapaForma[] = receta.decoraciones.map((d, i) => ({
    id: `forma-ref-${i}-${Math.random().toString(36).slice(2, 7)}`,
    tipo: 'forma', nombre: NOMBRE_DE_FIGURA[d.figura], visible: true, figura: d.figura,
    x: aX(d.x), y: aY(d.y), ancho: aX(d.ancho), alto: aAlto(d.alto),
    color: d.figura === 'puntos' || d.figura === 'ondas' ? textoLegibleSobre(coloresDeFondo[receta.fondo.tono][0]) : tonos[i % tonos.length]!,
    opacidad: OPACIDAD[d.figura],
  }));
  capas.splice(dondeVan < 0 ? capas.length : dondeVan, 0, ...adornos);

  // 3. Cada parte donde la tiene la referencia.
  const p = receta.posiciones;
  capas = capas.map((capa) => {
    if (capa.tipo === 'texto' && capa.rol === 'titulo' && p.titulo) {
      const ancho = aX(p.titulo.ancho);
      return { ...capa, x: aX(p.titulo.x), y: aY(p.titulo.y), ancho, tamano: tamanoDeTitulo(capa.texto, ancho, Math.min(W * 0.11, aAlto(p.titulo.alto) * 0.55)) };
    }
    if (capa.tipo === 'texto' && capa.rol === 'precio' && p.precio) {
      return { ...capa, x: aX(p.precio.x), y: aY(p.precio.y), ancho: Math.max(aX(p.precio.ancho), W * 0.26), tamano: Math.min(capa.tamano, Math.max(W * 0.045, aAlto(p.precio.alto) * 0.5)) };
    }
    if (capa.tipo === 'producto' && p.producto) {
      return { ...capa, x: aX(p.producto.x), y: aY(p.producto.y), ancho: aX(p.producto.ancho), alto: aAlto(p.producto.alto) };
    }
    if (capa.tipo === 'logo' && p.logo) {
      return { ...capa, x: aX(p.logo.x), y: aY(p.logo.y), lado: Math.max(W * 0.08, Math.min(aX(p.logo.ancho), aAlto(p.logo.alto))) };
    }
    if (capa.tipo === 'texto' && capa.rol === 'contacto' && p.contacto) {
      return { ...capa, x: aX(p.contacto.x), y: aY(p.contacto.y), ancho: Math.max(aX(p.contacto.ancho), W * 0.4) };
    }
    return capa;
  });
  // La etiqueta "Precio" va encima del precio, y la dirección debajo del contacto.
  const precio = capas.find((x): x is CapaTexto => x.tipo === 'texto' && x.rol === 'precio');
  const contacto = capas.find((x): x is CapaTexto => x.tipo === 'texto' && x.rol === 'contacto');
  capas = capas.map((capa) => {
    if (capa.tipo !== 'texto') return capa;
    if (capa.rol === 'etiqueta' && precio && p.precio) return { ...capa, x: precio.x, ancho: precio.ancho, y: Math.max(0, precio.y - capa.tamano * 1.4) };
    if (capa.rol === 'direccion' && contacto && p.contacto) return { ...capa, x: contacto.x, ancho: contacto.ancho, y: contacto.y + contacto.tamano * 2, alinear: contacto.alinear };
    return capa;
  });

  // 4. El precio como en la referencia: en pastilla, en una estrella de oferta o solo.
  if (precio && receta.precio !== 'pastilla') {
    const i = capas.findIndex((x) => x.id === precio.id);
    if (receta.precio === 'estallido') {
      const lado = Math.min(W * 0.36, Math.max(anchoDeTextoAproximado(precio.texto, precio.tamano) * 1.15, precio.tamano * 3.2));
      // La estrella entera dentro del flyer.
      const cx = Math.min(Math.max(precio.x + precio.ancho / 2, lado / 2 + W * 0.02), W - lado / 2 - W * 0.02);
      const cy = Math.max(precio.y + precio.tamano * 0.6, lado / 2 + arriba);
      const estrella: CapaForma = {
        id: `forma-estrella-${Math.random().toString(36).slice(2, 7)}`, tipo: 'forma', nombre: 'Estrella del precio', visible: true,
        figura: 'estallido', x: Math.round(cx - lado / 2), y: Math.round(cy - lado / 2), ancho: Math.round(lado), alto: Math.round(lado), color: c.acento, opacidad: 1,
      };
      const anchoTexto = Math.round(lado * 0.74);
      capas[i] = { ...precio, pastilla: null, color: c.sobreAcento, alinear: 'center', x: Math.round(cx - anchoTexto / 2), ancho: anchoTexto, y: Math.round(cy - precio.tamano * 0.57) };
      capas.splice(i, 0, estrella);
    } else {
      capas[i] = { ...precio, pastilla: null };
    }
  }

  // 5. Mayúsculas como la referencia; la fuente sigue siendo la de la marca.
  capas = capas.map((capa) => (capa.tipo === 'texto' && capa.rol === 'titulo' ? { ...capa, mayusculas: receta.letras.mayusculas } : capa));
  const parecidas = FUENTES_PARECIDAS[receta.letras.titulo];
  if (!parecidas.includes(datos.marca.tipografias.titulos)) {
    notas.push(`La referencia usa una letra ${receta.letras.titulo} en el título. Dejé ${datos.marca.tipografias.titulos}, la de tu marca. Si quieres probar otra, en la capa del título hay ${parecidas.slice(0, 2).join(' o ')}.`);
  }

  // 6. Cada texto suelto se lee sobre lo que tiene detrás.
  capas = legibles(capas, W, H);
  return { diseno: { ...base, capas }, notas };
}

/** El color que hay detrás de un punto: la última forma opaca o el fondo. */
function colorDetras(capas: Capa[], hasta: number, x: number, y: number): string | null {
  for (let i = hasta - 1; i >= 0; i--) {
    const capa = capas[i]!;
    if (!capa.visible) continue;
    if (capa.tipo === 'forma' && capa.opacidad >= 0.75 && (capa.figura === 'rectangulo' || capa.figura === 'circulo' || capa.figura === 'estallido')
      && x >= capa.x && x <= capa.x + capa.ancho && y >= capa.y && y <= capa.y + capa.alto) return capa.color;
    if (capa.tipo === 'fondo') return capa.estilo === 'foto' ? null : capa.colores[1];
  }
  return null;
}

function legibles(capas: Capa[], W: number, H: number): Capa[] {
  return capas.map((capa, i) => {
    if (capa.tipo === 'texto' && !capa.pastilla) {
      const detras = colorDetras(capas, i, Math.min(W - 1, capa.x + capa.ancho / 2), Math.min(H - 1, capa.y + capa.tamano * 0.6));
      return detras ? { ...capa, color: textoLegibleSobre(detras) } : capa;
    }
    if (capa.tipo === 'redes') {
      const detras = colorDetras(capas, i, capa.x, capa.y + capa.tamano / 2);
      if (!detras) return capa;
      const color = textoLegibleSobre(detras);
      return { ...capa, color, tinta: detras };
    }
    return capa;
  });
}

// ---------------------------------------------------------------------------
// La maqueta de un flyer: su estructura, sin fotos, textos, logos ni colores
// ---------------------------------------------------------------------------

const RecetaSinDescripcion = RecetaDeFlyer.omit({ descripcion: true });

const dos = (n: number) => Math.round(n * 100) / 100;
const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** El tipo de letra de una fuente, para la receta. */
function tipoDeLetra(fuente: string): Receta['letras']['titulo'] {
  for (const [tipo, fuentes] of Object.entries(FUENTES_PARECIDAS) as [Receta['letras']['titulo'], string[]][]) {
    if (fuentes.some((f) => fuente.includes(f))) return tipo;
  }
  return 'gruesa';
}

function tonoDe(color: string): Receta['fondo']['tono'] {
  const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : '#FFFFFF';
  if (luminancia(hex) < 0.18) return 'oscuro';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  return Math.max(r, g, b) - Math.min(r, g, b) > 0.35 ? 'color' : 'claro';
}

/**
 * La maqueta de un diseño, como receta: la plantilla, el tono y el estilo del
 * fondo, dónde va cada parte, los adornos, cómo resalta el precio y el tipo de
 * letra. Es lo único que se comparte con otros negocios del rubro: nunca sus
 * fotos, textos, logos ni colores. null si el diseño no se puede describir.
 */
export function recetaDesdeDiseno(diseno: DisenoDeFlyer): Receta | null {
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[diseno.formato];
  const [arriba, abajo] = diseno.formato === 'historia' ? [H * 0.14, H * 0.8] : [0, H];
  const fx = (v: number) => dos(entre(v / W, 0, 1));
  const fy = (v: number) => dos(entre((v - arriba) / (abajo - arriba), 0, 1));
  const fAlto = (v: number) => dos(entre(v / (abajo - arriba), 0.02, 1));
  const fAncho = (v: number) => dos(entre(v / W, 0.02, 1));
  const visibles = diseno.capas.filter((c) => c.visible);
  const texto = (rol: CapaTexto['rol']) => visibles.find((c): c is CapaTexto => c.tipo === 'texto' && c.rol === rol);
  const cajaDeTexto = (c: CapaTexto | undefined) => c && { x: fx(c.x), y: fy(c.y), ancho: fAncho(c.ancho), alto: fAlto(c.tamano * 2.4) };

  const fondo = visibles.find((c) => c.tipo === 'fondo');
  const estilo: Receta['fondo']['estilo'] = !fondo ? 'solido' : fondo.estilo === 'marca' ? 'radial' : fondo.estilo === 'foto' ? 'solido' : fondo.estilo;
  const titulo = texto('titulo');
  const precio = texto('precio');
  const producto = visibles.find((c) => c.tipo === 'producto');
  const logo = visibles.find((c) => c.tipo === 'logo');
  const estrella = visibles.find((c) => c.tipo === 'forma' && c.figura === 'estallido' && c.nombre === 'Estrella del precio');

  const candidata = {
    plantilla: (PLANTILLAS_DE_REFERENCIA as readonly string[]).includes(diseno.plantilla) ? diseno.plantilla : 'vitrina',
    fondo: { tono: tonoDe(fondo?.colores[0] ?? '#FFFFFF'), estilo },
    posiciones: Object.fromEntries(Object.entries({
      titulo: cajaDeTexto(titulo),
      precio: cajaDeTexto(precio),
      producto: producto && { x: fx(producto.x), y: fy(producto.y), ancho: fAncho(producto.ancho), alto: fAlto(producto.alto) },
      logo: logo && { x: fx(logo.x), y: fy(logo.y), ancho: fAncho(logo.lado), alto: fAlto(logo.lado) },
      contacto: cajaDeTexto(texto('contacto')),
    }).filter(([, caja]) => caja)),
    decoraciones: visibles
      .filter((c): c is CapaForma => c.tipo === 'forma' && !ESTRUCTURA.has(c.nombre) && c.nombre !== 'Estrella del precio')
      .slice(0, 6)
      .map((c) => ({
        figura: c.figura,
        x: dos(entre(c.x / W, -0.5, 1)),
        y: dos(entre((c.y - arriba) / (abajo - arriba), -0.5, 1)),
        ancho: fAncho(c.ancho),
        alto: fAlto(c.alto),
      })),
    precio: estrella ? 'estallido' : precio?.pastilla ? 'pastilla' : 'texto',
    letras: { titulo: tipoDeLetra(titulo?.fuente ?? ''), mayusculas: titulo?.mayusculas ?? true },
  };
  const lectura = RecetaSinDescripcion.safeParse(candidata);
  return lectura.success ? lectura.data : null;
}

/** Una receta que llegó de afuera (otro negocio o internet), validada; null si no sirve. */
export function leerReceta(dato: unknown): Receta | null {
  const lectura = RecetaSinDescripcion.safeParse(dato);
  return lectura.success ? lectura.data : null;
}

/** Una firma de la maqueta, para no sugerir dos veces la misma. */
export function firmaDeReceta(receta: Receta): string {
  const { descripcion: _d, ...resto } = receta;
  return JSON.stringify(resto);
}
