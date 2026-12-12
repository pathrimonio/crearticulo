/**
 * La conversación con el Jefe de equipo, guardada en el navegador por
 * negocio: lo que pidió la persona, lo que entendió el Jefe y lo que cada
 * agente fue dejando listo. Las fotos no se guardan (solo cuántas eran).
 */

export type Autor = 'persona' | 'jefe' | 'equipo';

export interface Tarjeta {
  tipo: 'entendido' | 'resultado';
  titulo: string;
  filas: string[];
  /** Adónde lleva el botón de la tarjeta, si tiene. */
  destino?: 'catalogo' | 'descargas' | 'imagenes' | 'marca';
  boton?: string;
}

export interface MensajeDeConversacion {
  id: string;
  de: Autor;
  /** Quién del equipo habla, cuando de es 'equipo' (por ejemplo, "Diseña tu marca"). */
  quien?: string;
  texto: string;
  fotos?: number;
  tarjeta?: Tarjeta;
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
