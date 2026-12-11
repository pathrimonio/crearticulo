import type { AltaNegocio, EstadoCoordinador, Marca, PasoAgente, PropuestaMarca } from '@crearticulo/agents';

export interface ProductoGuardado {
  id: string;
  tipo: 'producto' | 'servicio';
  nombre: string;
  precio: number | null;
  foto_url: string | null;
}

export interface NegocioGuardado {
  id: string;
  nombre: string;
  frase: string;
  rubro: string;
  moneda: string;
  productos: ProductoGuardado[];
}

/** Todo lo que la pantalla del dueño necesita para mostrar el avance y la marca. */
export interface Situacion {
  ejecucion: EstadoCoordinador | null;
  pasos: PasoAgente[];
  marcas: Marca[];
}

export interface FotosPorProducto {
  /** Índice del producto en el formulario → sus fotos. */
  [indice: number]: File[];
}

export interface Servicio {
  modo: 'demo' | 'supabase';
  correoDeSesion(): Promise<string | null>;
  enviarEnlace(correo: string): Promise<void>;
  salir(): Promise<void>;
  negocioActual(): Promise<NegocioGuardado | null>;
  /** HU01: guarda negocio, productos y fotos, y arranca al coordinador. */
  crearNegocio(alta: AltaNegocio, fotos: FotosPorProducto, logo?: File | null): Promise<NegocioGuardado>;
  /** US-CRE-12: avisa cada vez que cambia el avance o llega una marca. Devuelve cómo dejar de escuchar. */
  observar(negocioId: string, alCambiar: (situacion: Situacion) => void): () => void;
  reintentar(negocioId: string): Promise<void>;
  aprobarMarca(negocioId: string, marcaId: string): Promise<void>;
  rechazarMarca(negocioId: string, marcaId: string, comentario: string): Promise<void>;
  pedirOtraPropuesta(negocioId: string): Promise<void>;
  guardarMarcaManual(negocioId: string, marca: PropuestaMarca): Promise<void>;
}
