import {
  armarSecciones,
  construirEntradaMaquetador,
  piesDeRespaldo,
  presentacionDe,
  textoDePrecio,
  type Presentacion,
  type CategoriaDeCatalogo,
  type PiesDePublicacion,
  type PropuestaMarca,
} from '@crearticulo/agents';
import type { Hoja } from './xlsx.ts';
import { lineasDeContacto, type LineaDeContacto } from './contacto.ts';

/**
 * HU10: el catálogo listo para descargar. Lo arman la web y las pruebas a partir
 * de lo que el dueño ya aprobó; el PDF, los JPG y la hoja salen de aquí, así los
 * tres muestran lo mismo y en el mismo orden.
 */
export interface ProductoExportable {
  id: string;
  tipo: 'producto' | 'servicio';
  nombre: string;
  precio: number | null;
  /** "S/ 45.00" o "Consultar precio". */
  precio_texto: string;
  descripcion: string;
  caracteristicas: string[];
  tags: string[];
  seccion: string;
  /** El pie de publicación para redes (HU10 c3). */
  pie: string;
}

export interface SeccionExportable {
  id: string;
  nombre: string;
  /** El pie de la página de esta sección. */
  pie: string;
  productos: ProductoExportable[];
}

export interface CatalogoExportable {
  /** contacto: lo que el dueño dejó de WhatsApp y redes (US-CRE-15), ya limpio. */
  negocio: { nombre: string; frase: string; rubro: string; moneda: string; contacto: LineaDeContacto[] };
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'> & { version: number; presentacion: Presentacion };
  portada: { pie: string };
  secciones: SeccionExportable[];
  /** De dónde salieron los pies: el Maquetador o la plantilla de respaldo. */
  origen_de_pies: PiesDePublicacion['origen'];
}

export interface DatosParaExportar {
  negocio: { nombre: string; frase: string; rubro: string; moneda: string; redes_sociales?: Record<string, string | undefined> | null };
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias' | 'tono_voz'> & Partial<Pick<PropuestaMarca, 'presentacion' | 'estilo'>> & { version: number };
  categorias: CategoriaDeCatalogo[];
  fichas: { producto_id: string; categoria_id: string | null; nombre: string; descripcion: string; caracteristicas: string[] }[];
  /** En el orden en que el dueño los cargó. */
  productos: { id: string; tipo?: 'producto' | 'servicio' | null; precio: number | null }[];
  tags: Record<string, string[]>;
  /** Lo que escribió el Maquetador. Sin esto, o si falta algún pie, se completa con la plantilla. */
  pies?: Partial<PiesDePublicacion> | null;
}

export function armarCatalogoExportable(datos: DatosParaExportar): CatalogoExportable {
  const productoDe = new Map(datos.productos.map((p) => [p.id, p]));
  const secciones = armarSecciones(datos.categorias, datos.fichas, datos.productos.map((p) => p.id));
  const respaldo = secciones.length > 0 ? piesDeRespaldo(construirEntradaMaquetador(datos)) : null;
  const pies = datos.pies ?? {};
  let completos = Boolean(datos.pies?.portada);
  const pieDe = (tipo: 'secciones' | 'productos', id: string) => {
    const pie = pies[tipo]?.[id];
    if (pie) return pie;
    completos = false;
    return respaldo?.[tipo][id] ?? '';
  };
  const resultado: CatalogoExportable = {
    negocio: {
      nombre: datos.negocio.nombre,
      frase: datos.negocio.frase,
      rubro: datos.negocio.rubro,
      moneda: datos.negocio.moneda,
      contacto: lineasDeContacto(datos.negocio.redes_sociales),
    },
    marca: {
      paleta: datos.marca.paleta,
      tipografias: datos.marca.tipografias,
      version: datos.marca.version,
      presentacion: presentacionDe(datos.marca, datos.negocio.rubro),
    },
    portada: { pie: pies.portada || respaldo?.portada || '' },
    secciones: secciones.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      pie: pieDe('secciones', s.id),
      productos: s.fichas.map((f) => {
        const producto = productoDe.get(f.producto_id);
        const precio = producto?.precio ?? null;
        return {
          id: f.producto_id,
          tipo: producto?.tipo === 'servicio' ? 'servicio' : 'producto',
          nombre: f.nombre,
          precio,
          precio_texto: textoDePrecio(precio, datos.negocio.moneda),
          descripcion: f.descripcion,
          caracteristicas: f.caracteristicas,
          tags: datos.tags[f.producto_id] ?? [],
          seccion: s.nombre,
          pie: pieDe('productos', f.producto_id),
        };
      }),
    })),
    origen_de_pies: 'agente',
  };
  resultado.origen_de_pies = completos && datos.pies?.origen === 'agente' ? 'agente' : 'respaldo';
  return resultado;
}

export function todosLosProductos(catalogo: CatalogoExportable): ProductoExportable[] {
  return catalogo.secciones.flatMap((s) => s.productos);
}

/** Cada producto y cada página del catálogo tiene su pie (HU10 c3). Devuelve lo que falta. */
export function piesFaltantes(catalogo: CatalogoExportable): string[] {
  const faltan: string[] = [];
  if (!catalogo.portada.pie.trim()) faltan.push('Portada');
  for (const s of catalogo.secciones) {
    if (!s.pie.trim()) faltan.push(`Sección ${s.nombre}`);
    for (const p of s.productos) if (!p.pie.trim()) faltan.push(p.nombre);
  }
  return faltan;
}

/** "catalogo-dulce-tentacion.pdf" */
export function nombreDeArchivo(negocio: string, extension: string, detalle?: string): string {
  const slug = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  const partes = ['catalogo', slug(negocio) || 'negocio', detalle ? slug(detalle) : ''].filter(Boolean);
  return `${partes.join('-')}.${extension}`;
}

/** Las hojas del Excel: una fila por ficha y, aparte, los pies de cada página. */
export function hojasDelCatalogo(catalogo: CatalogoExportable): Hoja[] {
  return [
    {
      nombre: 'Productos y servicios',
      encabezados: ['Sección', 'Nombre', 'Tipo', 'Precio', 'Moneda', 'Descripción', 'Características', 'Tags', 'Pie de publicación'],
      anchos: [18, 28, 10, 10, 8, 50, 40, 28, 60],
      filas: todosLosProductos(catalogo).map((p) => [
        p.seccion,
        p.nombre,
        p.tipo === 'servicio' ? 'Servicio' : 'Producto',
        p.precio,
        p.precio === null ? 'Consultar' : catalogo.negocio.moneda,
        p.descripcion,
        p.caracteristicas.join('\n'),
        p.tags.join(', '),
        p.pie,
      ]),
    },
    {
      nombre: 'Pies de publicación',
      encabezados: ['Página', 'Pie de publicación'],
      anchos: [28, 80],
      filas: [
        ['Portada', catalogo.portada.pie],
        ...catalogo.secciones.map((s) => [`Sección ${s.nombre}`, s.pie]),
      ],
    },
  ];
}
