import type { CatalogoExportable, ProductoExportable } from './exportable.ts';
import type { Hoja } from './xlsx.ts';

/**
 * US-CRE-14: el plan de difusión. Con lo que el Maquetador ya escribió (un
 * texto por producto, por sección y por la portada) arma de 10 a 14
 * publicaciones repartidas en dos semanas, sin repetir producto en días
 * seguidos y alternando secciones, para que el dueño publique con constancia
 * sin pensar qué poner cada día.
 */
export const MINIMO_DE_PUBLICACIONES = 10;
export const MAXIMO_DE_PUBLICACIONES = 14;
export const DIAS_DEL_PLAN = 14;

export type TipoDePublicacion = 'catalogo' | 'seccion' | 'producto';
export type FormatoDePublicacion = 'post' | 'historia';

export interface PublicacionPlaneada {
  /** 1, 2, 3… en el orden en que se publican. */
  numero: number;
  /** AAAA-MM-DD, en la hora local del dueño. */
  fecha: string;
  dia_semana: string;
  /** Hora sugerida, "12:30" o "19:30". */
  hora: string;
  tipo: TipoDePublicacion;
  formato: FormatoDePublicacion;
  /** El producto de la imagen. En la portada y las secciones, el que la ilustra. */
  producto_id: string;
  /** "Torta de chocolate", "Sección Postres" o "Nuestro catálogo". */
  titulo: string;
  texto: string;
  hashtags: string[];
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Si hay que dejar días libres, se quitan primero los domingos, luego los miércoles y luego los sábados. */
const DIAS_A_DEJAR_LIBRES = [0, 3, 6];

function fechaLocal(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

/** El lunes siguiente a `hoy` (o el mismo día si es lunes), para empezar la semana con el plan. */
export function proximoLunes(hoy: Date): Date {
  const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const faltan = (8 - fecha.getDay()) % 7;
  fecha.setDate(fecha.getDate() + faltan);
  return fecha;
}

/** "Torta de chocolate" → "#TortaDeChocolate". Sin tildes ni signos, para que funcione en todas las redes. */
export function hashtag(texto: string): string {
  const palabras = texto
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const unido = palabras.map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('');
  return unido.length >= 2 ? `#${unido.slice(0, 40)}` : '';
}

function hashtagsDe(catalogo: CatalogoExportable, fuentes: string[], maximo = 5): string[] {
  const todos = [...fuentes, catalogo.negocio.rubro, catalogo.negocio.nombre].map(hashtag).filter(Boolean);
  return [...new Set(todos)].slice(0, maximo);
}

/** Los días del plan que llevan publicación, como desplazamientos desde el inicio. */
export function diasConPublicacion(inicio: Date, cantidad: number): number[] {
  const dias = Array.from({ length: DIAS_DEL_PLAN }, (_, i) => i);
  let sobran = DIAS_DEL_PLAN - cantidad;
  for (const libre of DIAS_A_DEJAR_LIBRES) {
    for (let i = dias.length - 1; i >= 0 && sobran > 0; i -= 1) {
      const dia = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + dias[i]!).getDay();
      if (dia === libre) {
        dias.splice(i, 1);
        sobran -= 1;
      }
    }
  }
  return dias.slice(0, cantidad);
}

/**
 * Los productos en un orden que alterna secciones: uno de cada sección por
 * vuelta. Así dos días seguidos no muestran la misma sección si hay más de una.
 */
function alternarSecciones(catalogo: CatalogoExportable): ProductoExportable[] {
  const colas = catalogo.secciones.map((s) => [...s.productos]).filter((c) => c.length > 0);
  const orden: ProductoExportable[] = [];
  while (colas.some((c) => c.length > 0)) {
    for (const cola of colas) {
      const siguiente = cola.shift();
      if (siguiente) orden.push(siguiente);
    }
  }
  return orden;
}

export interface OpcionesDelPlan {
  inicio: Date;
  /** Entre 10 y 14. Sin indicar: una por producto más la portada y las secciones, dentro de ese rango. */
  publicaciones?: number;
}

export function cantidadDePublicaciones(catalogo: CatalogoExportable, pedidas?: number): number {
  const productos = catalogo.secciones.reduce((n, s) => n + s.productos.length, 0);
  const sugeridas = pedidas ?? productos + catalogo.secciones.length + 2;
  return Math.min(MAXIMO_DE_PUBLICACIONES, Math.max(MINIMO_DE_PUBLICACIONES, Math.round(sugeridas)));
}

export function planDeDifusion(catalogo: CatalogoExportable, opciones: OpcionesDelPlan): PublicacionPlaneada[] {
  const productos = alternarSecciones(catalogo);
  if (productos.length === 0) return [];
  const cantidad = cantidadDePublicaciones(catalogo, opciones.publicaciones);
  const dias = diasConPublicacion(opciones.inicio, cantidad);
  const secciones = catalogo.secciones.filter((s) => s.productos.length > 0);

  // Qué va cada día: abre y cierra la portada; una sección cada cuatro días si hay más de una; el resto, productos.
  type Contenido = { tipo: TipoDePublicacion; seccion?: (typeof secciones)[number] };
  const contenidos: Contenido[] = [];
  let seccionesPorMostrar = secciones.length > 1 ? [...secciones] : [];
  for (let i = 0; i < cantidad; i += 1) {
    if (i === 0 || i === cantidad - 1) contenidos.push({ tipo: 'catalogo' });
    else if (i % 4 === 2 && seccionesPorMostrar.length > 0) contenidos.push({ tipo: 'seccion', seccion: seccionesPorMostrar.shift()! });
    else contenidos.push({ tipo: 'producto' });
  }

  const vecesMostrado = new Map<string, number>();
  let siguiente = 0;
  let anterior: string | null = null;
  const elegirProducto = (): ProductoExportable => {
    // El siguiente en la ronda que no sea el de ayer.
    for (let intento = 0; intento < productos.length; intento += 1) {
      const candidato = productos[(siguiente + intento) % productos.length]!;
      if (candidato.id !== anterior || productos.length === 1) {
        siguiente = (siguiente + intento + 1) % productos.length;
        return candidato;
      }
    }
    return productos[0]!;
  };

  return contenidos.map((contenido, i) => {
    const fecha = new Date(opciones.inicio.getFullYear(), opciones.inicio.getMonth(), opciones.inicio.getDate() + dias[i]!);
    const base = {
      numero: i + 1,
      fecha: fechaLocal(fecha),
      dia_semana: DIAS[fecha.getDay()]!,
      hora: i % 2 === 0 ? '19:30' : '12:30',
    };
    if (contenido.tipo === 'catalogo') {
      const portada = (i === 0 ? productos[0] : productos.find((p) => p.id !== anterior)) ?? productos[0]!;
      anterior = portada.id;
      return {
        ...base,
        tipo: 'catalogo' as const,
        formato: 'post' as const,
        producto_id: portada.id,
        titulo: i === 0 ? 'Nuestro catálogo' : 'Recuerda: pide tu catálogo',
        texto: catalogo.portada.pie,
        hashtags: hashtagsDe(catalogo, ['catálogo', ...catalogo.secciones.map((s) => s.nombre)]),
      };
    }
    if (contenido.tipo === 'seccion' && contenido.seccion) {
      const s = contenido.seccion;
      const portada = s.productos.find((p) => p.id !== anterior) ?? s.productos[0]!;
      anterior = portada.id;
      return {
        ...base,
        tipo: 'seccion' as const,
        formato: 'post' as const,
        producto_id: portada.id,
        titulo: `Sección ${s.nombre}`,
        texto: s.pie,
        hashtags: hashtagsDe(catalogo, [s.nombre, ...s.productos.flatMap((p) => p.tags)]),
      };
    }
    const producto = elegirProducto();
    const veces = vecesMostrado.get(producto.id) ?? 0;
    vecesMostrado.set(producto.id, veces + 1);
    anterior = producto.id;
    return {
      ...base,
      tipo: 'producto' as const,
      // La segunda vez que sale un producto, va como historia, para no repetir la misma imagen.
      formato: veces === 0 ? 'post' as const : 'historia' as const,
      producto_id: producto.id,
      titulo: producto.nombre,
      texto: producto.pie,
      hashtags: hashtagsDe(catalogo, [producto.nombre, ...producto.tags, producto.seccion]),
    };
  });
}

/** El nombre del archivo de la imagen de una publicación dentro del .zip del plan. */
export function archivoDePublicacion(p: PublicacionPlaneada): string {
  const slug = p.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'publicacion';
  return `${String(p.numero).padStart(2, '0')}-${p.fecha}-${slug}.jpg`;
}

export function hojaDelPlan(plan: PublicacionPlaneada[]): Hoja {
  return {
    nombre: 'Plan de difusión',
    encabezados: ['N.º', 'Fecha', 'Día', 'Hora sugerida', 'Qué publicar', 'Formato', 'Texto', 'Hashtags', 'Imagen'],
    anchos: [5, 12, 11, 10, 30, 10, 70, 40, 40],
    filas: plan.map((p) => [
      p.numero,
      p.fecha,
      p.dia_semana,
      p.hora,
      p.titulo,
      p.formato === 'post' ? 'Post' : 'Historia',
      p.texto,
      p.hashtags.join(' '),
      archivoDePublicacion(p),
    ]),
  };
}

function escaparIcs(texto: string): string {
  return texto.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

/** Corta las líneas largas del .ics en trozos de 74 caracteres, como pide el formato. */
function plegar(linea: string): string {
  const partes: string[] = [];
  for (let i = 0; i < linea.length; i += 74) partes.push(linea.slice(i, i + 74));
  return partes.join('\r\n ');
}

/**
 * El plan como calendario (.ics) para el celular: cada publicación es un
 * recordatorio de 15 minutos con su texto y sus hashtags listos para copiar.
 */
export function calendarioDelPlan(plan: PublicacionPlaneada[], negocio: string, creado = new Date()): string {
  const sello = creado.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const eventos = plan.flatMap((p) => {
    const inicio = `${p.fecha.replace(/-/g, '')}T${p.hora.replace(':', '')}00`;
    const [h, m] = p.hora.split(':').map(Number) as [number, number];
    const finMinutos = h * 60 + m + 15;
    const fin = `${p.fecha.replace(/-/g, '')}T${String(Math.floor(finMinutos / 60)).padStart(2, '0')}${String(finMinutos % 60).padStart(2, '0')}00`;
    return [
      'BEGIN:VEVENT',
      `UID:${p.fecha}-${p.numero}-${p.producto_id}@crearticulo`,
      `DTSTAMP:${sello}`,
      `DTSTART:${inicio}`,
      `DTEND:${fin}`,
      plegar(`SUMMARY:${escaparIcs(`Publicar: ${p.titulo} (${p.formato === 'post' ? 'post' : 'historia'})`)}`),
      plegar(`DESCRIPTION:${escaparIcs(`${p.texto}\n\n${p.hashtags.join(' ')}\n\nImagen: ${archivoDePublicacion(p)}`)}`),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0M',
      plegar(`DESCRIPTION:${escaparIcs(`Hoy toca publicar ${p.titulo}`)}`),
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Crearticulo//Plan de difusion//ES',
    'CALSCALE:GREGORIAN',
    plegar(`X-WR-CALNAME:${escaparIcs(`Plan de difusión de ${negocio}`)}`),
    ...eventos,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
