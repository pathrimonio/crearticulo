import type { Acceso } from './acceso.ts';
import type { RespuestaDelJefe } from './jefe.ts';
import type { CambioEntendido, ContextoDelCambio, EncargoEntendido } from '@crearticulo/agents';
import type { CalificacionDePieza, EstructuraDelRubro } from '@crearticulo/templates/descargas';
import type { AltaNegocio, CostoDeLlamada, DisponibilidadDeNiveles, EscenaGuardada, EstiloCreativo, FormatoDeEscena, NivelDeDetalle, FondoDeRecorte, PosicionDeRecorte, Recorte, Composicion, DecisionDeImagenEncontrada, DecisionDePieza, ImagenEncontrada, ResultadoDeBusqueda, EstadoCoordinador, Ficha, FichaContenido, Marca, PasoAgente, PiesDePublicacion, PropuestaMarca, InspiracionWeb, RecetaDeFlyer, RedesSociales, RespuestaDeInspiracion, ResultadoDeFoto, ResultadoDeBusquedaDeFotos, ResultadoDeFotosParaNuevo, FotoParaNuevo, TipoDeExportacion } from '@crearticulo/agents';

/** La estructura de un flyer, sin la descripción del modelo. */
export type MaquetaDeFlyer = InspiracionWeb['receta'];

export interface ProductoGuardado {
  id: string;
  tipo: 'producto' | 'servicio';
  nombre: string;
  precio: number | null;
  foto_url: string | null;
  /** US-CRE-21: lo fabrica otra empresa; el Buscador trae fotos y datos de su marca. */
  es_comercial?: boolean;
  marca_modelo?: string | null;
  /** US-CRE-16: la foto no la tomó el dueño (es la de la marca): las piezas dicen "Imagen ilustrativa". */
  foto_ilustrativa?: boolean;
  /** Un aviso corto que el dueño pone en la tarjeta del catálogo, como "Nuevo" u "Oferta". */
  insignia?: string | null;
  /** Las otras fotos de internet que eligió al agregarlo: se ven en su ficha. La principal es foto_url. */
  galeria?: FotoDeGaleria[];
}

/** Una foto de la galería de un producto, con el crédito de dónde salió. */
export interface FotoDeGaleria {
  url: string;
  dominio: string | null;
  pagina_url: string | null;
  fuente: 'tavily' | 'serper' | 'pixabay' | 'openverse' | null;
  licencia: string | null;
  autor: string | null;
}

/** Un producto o servicio que el dueño registra desde el catálogo. */
export interface ProductoNuevo {
  tipo: 'producto' | 'servicio';
  nombre: string;
  precio: number | null;
  /** Qué es, cómo es, qué incluye: ayuda al Redactor. */
  notas_dueno?: string;
  /** La sección del catálogo donde va; sin ella, queda en "Sin sección". */
  categoria_id?: string | null;
  foto?: File | null;
  /** La foto de internet que eligió en el formulario (si no subió la suya). */
  foto_encontrada?: FotoParaNuevo | null;
  /** Las otras fotos de internet que eligió: van a la galería de su ficha. */
  fotos_extra?: FotoParaNuevo[];
  /** No subió ni eligió una: la foto se crea con IA con el nombre y la descripción. */
  foto_con_ia?: boolean;
  /** El nombre comercial (marca y modelo), si lo vende de una marca que existe: el Redactor y el Buscador lo usan. */
  marca_modelo?: string | null;
}

/** Cómo terminó cada producto de un lote: guardado (con su aviso, si hubo) o con el motivo en palabras. */
export type ResultadoDelLote = { nombre: string } & (
  | { producto: ProductoGuardado & { aviso?: string }; error?: undefined }
  | { producto?: undefined; error: string }
);

/** Lo que se busca para encontrar la foto de un producto que todavía no está guardado. */
export interface BusquedaDeFotoNueva {
  nombre: string;
  notas?: string;
  consulta?: string;
}

/** Lo que el dueño cambia en la etiqueta de un producto en el catálogo (el nombre va por la ficha). */
export interface EtiquetaDeProducto {
  precio: number | null;
  insignia: string | null;
}

/** Largo máximo de la insignia: cabe en la tarjeta del mosaico en el celular. */
export const LARGO_DE_INSIGNIA = 24;

export interface NegocioGuardado {
  id: string;
  nombre: string;
  frase: string;
  rubro: string;
  moneda: string;
  /** El logo que el dueño subió al iniciar, con una dirección para verlo. Sin logo, la marca usa sus iniciales. */
  logo_url?: string | null;
  /** El último nivel de detalle que usó para generar imágenes. Sin dato: el de siempre. */
  nivel_detalle?: NivelDeDetalle;
  /** US-CRE-15: WhatsApp, Instagram, TikTok, Facebook y web, como los dejó el dueño. Van en las piezas y en el PDF. */
  redes?: RedesSociales | null;
  productos: ProductoGuardado[];
  /** US-CRE-17: los que el dueño quitó del catálogo. No salen en las descargas y se pueden volver a agregar. */
  retirados?: ProductoGuardado[];
}

/** Una sección del catálogo (padre_id nulo) o una subcategoría dentro de ella. */
export interface CategoriaGuardada {
  id: string;
  nombre: string;
  orden: number;
  padre_id: string | null;
}

/** Lo más largo que puede ser el nombre de una sección del catálogo. */
export const LARGO_DE_SECCION = 60;

/** El nombre de una sección nueva, sin espacios de más. Avisa si está vacío o es muy largo. */
export function nombreDeSeccion(nombre: string): string {
  const limpio = nombre.trim().replace(/\s+/g, ' ');
  if (!limpio) throw new Error('Escribe el nombre de la sección nueva.');
  if (limpio.length > LARGO_DE_SECCION) throw new Error(`El nombre de la sección admite hasta ${LARGO_DE_SECCION} caracteres.`);
  return limpio;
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
  /** Dirección para ver el producto recortado (PNG con transparencia), si el dueño lo recortó. */
  recorte_url?: string | null;
  /** Dirección para ver la escena con IA que el dueño eligió como imagen, si eligió una. */
  escena_url?: string | null;
}

/** Una escena con IA de un producto, con una dirección para verla. */
export type EscenaConUrl = EscenaGuardada & { url: string | null };

/**
 * Recortar el producto de una pieza, cambiarle el fondo de marca, moverlo o
 * cambiarle el tamaño, o quitar el recorte (null). Sin posición se conserva la
 * que tenía; un recorte nuevo empieza centrado. Con restaurar se vuelve a un
 * recorte que la pieza ya tuvo, al deshacer o rehacer un cambio.
 */
export type CambioDeRecorte =
  | { png?: Blob; metodo?: 'modelo' | 'rapido'; fondo: FondoDeRecorte; posicion?: PosicionDeRecorte; restaurar?: never }
  | { restaurar: Recorte }
  | null;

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
  /** US-CRE-21: fotos que encontró el Buscador, con su fuente, para que el dueño decida. */
  imagenes_encontradas: ImagenEncontrada[];
  /** US-CRE-21: producto_id → dirección para ver la foto de la marca que aprobó el dueño. */
  fotos_de_la_marca: Record<string, string>;
  /** US-CRE-21: producto_id → qué encontró el Buscador (fuente o por qué no encontró nada). */
  busquedas: Record<string, ResultadoDeBusqueda>;
  /** producto_id → sus escenas con IA, de la más antigua a la más nueva. */
  escenas?: Record<string, EscenaConUrl[]>;
  /** Productos guardados sin imagen: producto_id → la foto que el dueño subió después. */
  fotos_subidas?: Record<string, string>;
  /** Productos guardados sin imagen: producto_id → la imagen creada con IA que eligió como foto. */
  fotos_con_ia?: Record<string, string>;
  /** Productos guardados sin imagen: producto_id → cuántas veces buscó fotos en internet. */
  busquedas_de_fotos?: Record<string, number>;
}

export const SITUACION_VACIA: Situacion = {
  ejecucion: null, pasos: [], marcas: [], catalogo: CATALOGO_VACIO, piezas: [], pies: null,
  imagenes_encontradas: [], fotos_de_la_marca: {}, busquedas: {},
};

/** US-CRE-21: el negocio con la foto de la marca en lugar de la del dueño, donde el dueño la aprobó. */
export function conFotosDeLaMarca(negocio: NegocioGuardado, situacion: Situacion): NegocioGuardado {
  const subidas = situacion.fotos_subidas ?? {};
  const conIa = situacion.fotos_con_ia ?? {};
  if ([situacion.fotos_de_la_marca, subidas, conIa].every((f) => Object.keys(f).length === 0)) return negocio;
  return {
    ...negocio,
    productos: negocio.productos.map((p) => {
      // La de internet o la creada con IA se muestran como imagen ilustrativa.
      const deLaMarca = situacion.fotos_de_la_marca[p.id] ?? conIa[p.id];
      if (deLaMarca) return { ...p, foto_url: deLaMarca, foto_ilustrativa: true };
      return p.foto_url || !subidas[p.id] ? p : { ...p, foto_url: subidas[p.id]! };
    }),
  };
}

/** HU10 c4: cada descarga queda registrada con la versión de la marca que se usó. */
export interface ExportacionRegistrada {
  marca_version: number;
}

export interface FotosPorProducto {
  /** Índice del producto en el formulario → sus fotos. */
  [indice: number]: File[];
}

export interface Servicio extends Acceso {
  modo: 'demo' | 'supabase';
  salir(): Promise<void>;
  negocioActual(): Promise<NegocioGuardado | null>;
  /** Lo que costó cada llamada a Gemini y Tavily de este negocio, de la más reciente a la más antigua. */
  costos(negocioId: string): Promise<CostoDeLlamada[]>;
  /** HU01: guarda negocio, productos y fotos, y arranca al coordinador. */
  crearNegocio(alta: AltaNegocio, fotos: FotosPorProducto, logo?: File | null): Promise<NegocioGuardado>;
  /** El dueño sube su logo desde la cabecera de su marca. Devuelve la dirección para verlo. */
  subirLogo(negocioId: string, logo: File): Promise<string | null>;
  /** US-CRE-15: el dueño corrige su WhatsApp y sus redes. Devuelve cómo quedaron. */
  guardarRedes(negocioId: string, redes: RedesSociales): Promise<RedesSociales>;
  /** US-CRE-17: quita un producto del catálogo ('retirado') o lo vuelve a agregar ('activo'). No borra su ficha ni sus imágenes. */
  cambiarEstadoDeProducto(negocioId: string, productoId: string, estado: 'activo' | 'retirado'): Promise<void>;
  /**
   * Registra un producto o servicio nuevo desde el catálogo, con su foto si
   * hay, y lo manda por el mismo camino que los demás: el Redactor escribe su
   * ficha y el Diseñador prepara su imagen. Devuelve el producto guardado.
   */
  /** aviso: el producto quedó guardado pero algo de su foto no salió (se arregla desde Imágenes). */
  agregarProducto(negocioId: string, nuevo: ProductoNuevo): Promise<ProductoGuardado & { aviso?: string }>;
  /**
   * Varios productos a la vez, por ejemplo las fotos que mandó juntas a
   * Catalia: los productos y sus fotos se guardan en paralelo y al equipo se
   * le avisa de uno en uno (así nadie pisa el avance del otro). Uno que falla
   * no detiene a los demás. Los resultados vienen en el mismo orden.
   */
  agregarProductos(negocioId: string, nuevos: ProductoNuevo[]): Promise<ResultadoDelLote[]>;
  /** El orden de los productos en el catálogo, en las descargas y en el PDF: todos los ids, en el orden nuevo. */
  ordenarProductos(negocioId: string, productoIds: string[]): Promise<void>;
  /** Cambia el precio y la insignia de un producto. */
  editarEtiqueta(negocioId: string, productoId: string, etiqueta: EtiquetaDeProducto): Promise<void>;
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
  /** Crea una sección nueva del catálogo (o devuelve la que ya tiene ese nombre), para mover ahí un producto. */
  crearSeccion(negocioId: string, nombre: string): Promise<CategoriaGuardada>;
  /** US-CRE-21: usar o descartar una foto que encontró el Buscador. Usarla la copia a las fotos del negocio. */
  decidirImagenEncontrada(negocioId: string, imagenId: string, decision: DecisionDeImagenEncontrada): Promise<void>;
  /** El dueño da por revisadas las fichas y sigue la etapa de imágenes. */
  fichasRevisadas(negocioId: string): Promise<void>;
  /** El dueño recorta el producto en su navegador y elige un fondo de su marca. */
  guardarRecorte(negocioId: string, piezaId: string, cambio: CambioDeRecorte): Promise<void>;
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
  /** Qué niveles de imagen se pueden usar con los modelos de la clave de pago. null: no se pudo saber. */
  modelosDisponibles(): Promise<DisponibilidadDeNiveles | null>;
  /** Genera una escena con IA del producto (se cobra; tope de 3 por producto). */
  /** Genera una imagen con el nivel elegido en ese momento; ese nivel queda como el último usado. */
  /** formato: dónde se va a usar (catálogo, post, post vertical o historia); elige la proporción y el estilo. Sin dato, el catálogo. */
  generarEscena(negocioId: string, productoId: string, idea?: string, nivel?: NivelDeDetalle, formato?: FormatoDeEscena, estiloCreativo?: EstiloCreativo): Promise<void>;
  /**
   * Lee el estilo de un flyer de referencia (Gemini con la clave gratuita) y
   * devuelve su receta: plantilla, fondo, posiciones, adornos y letras. La
   * imagen no se guarda y no se copia nada de ella.
   */
  leerReferencia(negocioId: string, imagen: { mime: 'image/jpeg' | 'image/png' | 'image/webp'; base64: string }): Promise<RecetaDeFlyer>;
  /**
   * Guarda la maqueta de un flyer descargado: solo su estructura (plantilla,
   * posiciones, adornos y tipo de letra), sin fotos, textos, logos ni colores,
   * para sugerírsela a otros negocios del rubro.
   */
  guardarMaqueta(negocioId: string, receta: MaquetaDeFlyer): Promise<void>;
  /** Las maquetas de otros negocios del rubro, la más usada primero. Solo con 3 negocios o más. */
  maquetasDelRubro(negocioId: string): Promise<{ receta: MaquetaDeFlyer; negocios: number }[]>;
  /**
   * La estructura de los flyers mejor posicionados en internet para el rubro.
   * Sin buscar, solo devuelve lo ya guardado (sin costo); buscando, cuesta una
   * búsqueda de Tavily y Gemini la lee con la clave gratuita.
   */
  inspiracionDeInternet(negocioId: string, buscar: boolean): Promise<RespuestaDeInspiracion>;
  /** Usa una escena como imagen del producto en el catálogo, o vuelve a la imagen de antes (null). */
  usarEscena(negocioId: string, piezaId: string, escenaId: string | null): Promise<void>;
  /** Producto guardado sin imagen: busca fotos en internet (se cobra; tope de 3 por producto con fotos). */
  buscarFotos(negocioId: string, productoId: string, consulta?: string): Promise<ResultadoDeBusquedaDeFotos>;
  /** Usa una de las fotos encontradas para la imagen de catálogo. */
  usarFotoEncontrada(negocioId: string, imagenId: string): Promise<ResultadoDeFoto>;
  /** Sube una foto del dueño para un producto que no tenía y la usa para la imagen de catálogo. */
  subirFotoDeProducto(negocioId: string, productoId: string, archivo: File): Promise<ResultadoDeFoto>;
  /** Al agregar un producto: fotos de internet con su nombre y descripción, para elegir una antes de guardarlo. */
  buscarFotosParaNuevo(negocioId: string, busqueda: BusquedaDeFotoNueva): Promise<ResultadoDeFotosParaNuevo>;
  /** Catalia: el dueño eligió en la conversación una foto de internet para un producto recién creado (antes de sus fichas). */
  elegirFotoDeInternet(negocioId: string, productoId: string, foto: FotoParaNuevo): Promise<void>;
  /** Usa como foto del producto una imagen que creó con IA (para un producto sin foto). */
  usarEscenaComoFoto(negocioId: string, escenaId: string): Promise<ResultadoDeFoto>;
  /** US-CRE-22: las notas que el dueño les puso a sus piezas por plataforma. */
  calificaciones(negocioId: string): Promise<CalificacionDePieza[]>;
  /** US-CRE-22: el dueño califica de 1 a 5 qué tan convincente es una pieza para vender. Volver a calificar cambia la nota. */
  calificarPieza(negocioId: string, calificacion: CalificacionDePieza): Promise<void>;
  /** US-CRE-22: los promedios de otros negocios de su rubro (solo con 3 negocios o más). */
  estructurasDelRubro(negocioId: string): Promise<EstructuraDelRubro[]>;
  /** El Jefe de equipo entiende la instrucción inicial (y mira las fotos) para armar el alta. Nunca falla: sin modelo, usa sus reglas. */
  entenderEncargo(texto: string, fotos: File[]): Promise<RespuestaDelJefe<EncargoEntendido>>;
  /** El Jefe de equipo reparte un pedido de cambio en acciones para el agente que toca. Nunca falla: sin modelo, usa sus reglas. */
  entenderCambio(negocioId: string, texto: string, contexto: ContextoDelCambio): Promise<RespuestaDelJefe<CambioEntendido>>;
}
