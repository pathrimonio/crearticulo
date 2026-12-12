/**
 * La conversación con Catalia, guardada en el navegador por
 * negocio: lo que pidió la persona, lo que entendió el Jefe y lo que cada
 * agente fue dejando listo. Las fotos no se guardan (solo cuántas eran).
 */
import type { EstiloCreativo } from '@crearticulo/agents';
import type { FilaDeLote } from './loteDeFotos.ts';

export type Autor = 'persona' | 'jefe' | 'equipo';

export interface Tarjeta {
  tipo: 'entendido' | 'resultado';
  titulo: string;
  filas: string[];
  /** Adónde lleva el botón de la tarjeta, si tiene. */
  destino?: 'catalogo' | 'descargas' | 'imagenes' | 'marca';
  boton?: string;
}

/** Una foto que Catalia propone para un producto (de internet o de ejemplo en la demo). */
export interface FotoPropuesta {
  imagen_url: string;
  pagina_url: string;
  pagina_titulo: string;
  dominio: string;
  de_la_marca: boolean;
  fuente: 'tavily' | 'serper' | 'pixabay' | 'openverse';
  licencia: string;
  autor: string;
  descarga_url?: string;
}

/** Lo que la persona responde tocando, dentro de la conversación. */
export type Interactivo =
  | { tipo: 'fotos'; productoId: string; nombre: string; opciones: FotoPropuesta[]; buscando?: boolean; elegida?: number | 'propia' | 'ninguna' }
  | { tipo: 'paletas'; marcaId: string; opciones: { nombre: string; detalle: string; paleta: { hex: string; rol: string; nombre: string }[] }[]; elegida?: number; confirmada?: boolean }
  | { tipo: 'redes' }
  | { tipo: 'editar' }
  /** El diseño del catálogo en PDF; al armarlo, Catalia lo entrega en la conversación. */
  | { tipo: 'catalogo'; armado?: boolean }
  /** El catálogo en PDF entregado: al tocarlo se ve y se descarga. */
  | { tipo: 'pdf' }
  /** Varios productos de una vez (con sus fotos o pedidos en palabras): Catalia pregunta qué es cada uno, su sección y su nombre comercial. */
  | { tipo: 'lote'; filas: FilaDeLote[]; estado?: 'agregando' | 'listo'; resumen?: string }
  /** Elegir varias fotos y darles un mismo estilo de foto de catálogo. */
  | {
    tipo: 'estilo';
    seleccion: string[];
    estilo?: EstiloCreativo;
    estado?: 'creando' | 'listo';
    /** Los productos que ya quedaron con el estilo, y los que no (con el motivo). */
    listos?: string[];
    fallidos?: { id: string; nombre: string; motivo: string }[];
  };

export interface MensajeDeConversacion {
  id: string;
  de: Autor;
  /** Quién del equipo habla, cuando de es 'equipo' (por ejemplo, "Diseña tu marca"). */
  quien?: string;
  texto: string;
  fotos?: number;
  tarjeta?: Tarjeta;
  interactivo?: Interactivo;
  hora: number;
}

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

const clave = (negocioId: string) => `crearticulo:conversacion:${negocioId}`;
const MENSAJES_GUARDADOS = 120;

export function leerConversacion(negocioId: string, almacen: Almacen = localStorage): MensajeDeConversacion[] {
  try {
    const crudo = almacen.getItem(clave(negocioId));
    const lista = crudo ? (JSON.parse(crudo) as unknown) : [];
    return Array.isArray(lista) ? (lista as MensajeDeConversacion[]).filter((m) => typeof m?.texto === 'string') : [];
  } catch {
    return [];
  }
}

export function guardarConversacion(negocioId: string, mensajes: MensajeDeConversacion[], almacen: Almacen = localStorage): void {
  try {
    almacen.setItem(clave(negocioId), JSON.stringify(mensajes.slice(-MENSAJES_GUARDADOS)));
  } catch {
    // Sin espacio en el navegador: la conversación sigue en pantalla.
  }
}

let contador = 0;
export function mensaje(de: Autor, texto: string, extra: Partial<MensajeDeConversacion> = {}): MensajeDeConversacion {
  contador += 1;
  return { id: `${Date.now().toString(36)}-${contador}`, de, texto, hora: Date.now(), ...extra };
}

/**
 * Los pasos de Catalia con la persona, para un negocio que nació de la
 * conversación: primero elige las fotos de sus productos y después la paleta
 * de su marca; recién entonces el equipo sigue solo hasta el final.
 */
export interface GuiaDeCatalia {
  fotos: 'pendiente' | 'lista';
  paleta: 'pendiente' | 'lista';
  /** Si subió su logo: la primera paleta sale de sus colores. */
  logo: boolean;
}

const claveDeGuia = (negocioId: string) => `crearticulo:catalia:${negocioId}`;

export function leerGuia(negocioId: string, almacen: Almacen = localStorage): GuiaDeCatalia | null {
  try {
    const crudo = almacen.getItem(claveDeGuia(negocioId));
    const guia = crudo ? (JSON.parse(crudo) as Partial<GuiaDeCatalia>) : null;
    if (!guia || typeof guia !== 'object') return null;
    return { fotos: guia.fotos === 'lista' ? 'lista' : 'pendiente', paleta: guia.paleta === 'lista' ? 'lista' : 'pendiente', logo: Boolean(guia.logo) };
  } catch {
    return null;
  }
}

export function guardarGuia(negocioId: string, guia: GuiaDeCatalia, almacen: Almacen = localStorage): void {
  try {
    almacen.setItem(claveDeGuia(negocioId), JSON.stringify(guia));
  } catch {
    // Sin espacio: la guía sigue en esta visita.
  }
}
