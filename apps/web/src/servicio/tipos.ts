import type { AltaNegocio, Composicion, DecisionDePieza, EstadoCoordinador, Ficha, FichaContenido, Marca, PasoAgente, PiesDePublicacion, PropuestaMarca, TipoDeExportacion } from '@crearticulo/agents';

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

/** Una sección del catálogo (padre_id nulo) o una subcategoría dentro de ella. */
export interface CategoriaGuardada {
  id: string;
  nombre: string;
  orden: number;
  padre_id: string | null;
}

/** HU06 y N1: secciones, la ficha vigente de cada producto y sus tags. */
export interface Catalogo {
  categorias: CategoriaGuardada[];
  fichas: Ficha[];
  /** producto_id → sus tags. */
  tags: Record<string, string[]>;
}

export const CATALOGO_VACIO: Catalogo = { categorias: [], fichas: [], tags: {} };

/** HU07 y HU09: la pieza vigente de un producto. La foto es la original del producto. */
export interface PiezaGuardada {
  id: string;
  producto_id: string;
  composicion: Composicion;
  /** null: falta decidir; true: aprobada; false: el dueño pidió otra. */
  aprobada: boolean | null;
  created_at: string;
}

/** Todo lo que la pantalla del dueño necesita para mostrar el avance, la marca y el catálogo. */
export interface Situacion {
  ejecucion: EstadoCoordinador | null;
  pasos: PasoAgente[];
  marcas: Marca[];
  catalogo: Catalogo;
  /** La pieza vigente de cada producto (la más reciente). */
  piezas: PiezaGuardada[];
  /** HU10: los pies de publicación que escribió el Maquetador, cuando terminó. */
  pies: PiesDePublicacion | null;
}

export const SITUACION_VACIA: Situacion = { ejecucion: null, pasos: [], marcas: [], catalogo: CATALOGO_VACIO, piezas: [], pies: null };

/** HU10 c4: cada descarga queda registrada con la versión de la marca que se usó. */
export interface ExportacionRegistrada {
  marca_version: number;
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
  /** Intenta de nuevo lo que falló, sin empezar desde cero. */
  reintentar(negocioId: string): Promise<void>;
  aprobarMarca(negocioId: string, marcaId: string): Promise<void>;
  rechazarMarca(negocioId: string, marcaId: string, comentario: string): Promise<void>;
  pedirOtraPropuesta(negocioId: string): Promise<void>;
  guardarMarcaManual(negocioId: string, marca: PropuestaMarca): Promise<void>;
  /** N1: el dueño corrige una ficha; queda una versión nueva hecha a mano. */
  editarFicha(negocioId: string, productoId: string, ficha: FichaContenido): Promise<void>;
  /** HU06: el dueño cambia un producto de sección. */
  moverProducto(negocioId: string, productoId: string, categoriaId: string): Promise<void>;
  /** El dueño da por revisadas las fichas y sigue la etapa de imágenes. */
  fichasRevisadas(negocioId: string): Promise<void>;
  /** HU09: aprobar una imagen, volver a la foto original o pedir otra con un comentario. */
  decidirPieza(negocioId: string, piezaId: string, decision: DecisionDePieza, comentario?: string): Promise<void>;
  /** HU09: aprueba de una vez todas las imágenes que falta decidir. */
  aprobarTodasLasPiezas(negocioId: string): Promise<void>;
  /** El dueño terminó de revisar las imágenes y sigue el armado del catálogo. */
  imagenesRevisadas(negocioId: string): Promise<void>;
  /** HU10: registra una descarga del catálogo. El archivo se arma en el navegador. */
  registrarExportacion(negocioId: string, tipo: TipoDeExportacion, archivo: string): Promise<ExportacionRegistrada>;
  /** Vuelve a lanzar los pasos que quedaron en cola (por ejemplo, tras un corte). */
  reanudar(negocioId: string): Promise<void>;
}
