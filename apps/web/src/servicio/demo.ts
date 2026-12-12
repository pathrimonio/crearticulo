import {
  COSTO_DE_INSPIRACION_USD,
  posicionAGuardar,
  type RecetaDeFlyer,
  NIVEL_POR_DEFECTO,
  NIVELES,
  quedanEscenas,
  consultaDeFotos,
  consultaParaProductoNuevo,
  busquedasParaNuevosDeHoy,
  problemaDeFotoSubida,
  quedanBusquedas,
  queHacerConFotoNueva,
  COMENTARIO_DE_FOTO_NUEVA,
  type ResultadoDeFoto,
  type EscenaGuardada,
  AltaNegocio,
  RedesSociales,
  aplanarClasificacion,
  clasificarCatalogo,
  clienteGrabado,
  composicionOriginal,
  construirEntradaDisenador,
  construirEntradaMaquetador,
  construirEntradaEstratega,
  construirEntradaRedactor,
  construirEntradaTaxonomo,
  CARACTERISTICAS_MAXIMAS,
  costoDeTavily,
  costoDeTextoGemini,
  CREDITOS_POR_BUSQUEDA,
  dominioDe,
  palabraDeMarca,
  PEDIDOS_DE_BUSQUEDA_POR_PRODUCTO,
  imagenesEncontradasEditables,
  investigacionDelPaso,
  resultadosDeBusqueda,
  SalidaBuscador,
  disenarPieza,
  edicionManualDisponible,
  escribirFicha,
  escribirPies,
  ErrorDeTransicion,
  fichasEditables,
  FichaContenido,
  normalizarTag,
  piezasPorDecidir,
  piezasVigentes,
  proponerMarca,
  puedeAgregarProductos,
  PRODUCTOS_MAXIMOS,
  puedeExportar,
  transicion,
  versionSiguiente,
  type Agente,
  type CostoDeLlamada,
  type DecisionDeImagenEncontrada,
  type DecisionDePieza,
  type ImagenEncontrada,
  type EstadoCoordinador,
  type Evento,
  type Ficha,
  type Marca,
  type PasoAgente,
  type PiesDePublicacion,
  type PropuestaMarca,
  type FotoParaNuevo,
  LICENCIA_DE_PIXABAY,
} from '@crearticulo/agents';
import { crearAccesoDemo } from './acceso-demo.ts';
import { cambioConReglas, encargoConReglas } from './jefe.ts';
import type { CalificacionDePieza } from '@crearticulo/templates/descargas';
import v1 from '../../../../fixtures/demo/respuestas/estratega-v1.json';
import v2 from '../../../../fixtures/demo/respuestas/estratega-v2.json';
import v3 from '../../../../fixtures/demo/respuestas/estratega-v3.json';
import negocioDeEjemplo from '../../../../fixtures/demo/negocio.json';
import taxonomoGrabado from '../../../../fixtures/demo/respuestas/taxonomo.json';
import redactorGrabado from '../../../../fixtures/demo/respuestas/redactor.json';
import disenadorGrabado from '../../../../fixtures/demo/respuestas/disenador.json';
import maquetadorGrabado from '../../../../fixtures/demo/respuestas/maquetador.json';
import { LARGO_DE_INSIGNIA, nombreDeSeccion, type EtiquetaDeProducto } from './tipos.ts';
import { leerProductoNuevo } from './productoNuevo.ts';
import type { CategoriaGuardada, FotosPorProducto, NegocioGuardado, PiezaGuardada, Servicio, Situacion } from './tipos.ts';

/**
 * Modo demo: todo vive en el navegador (localStorage) y los agentes responden
 * con las respuestas de ejemplo de fixtures/demo. Usa la misma máquina de
 * estados del coordinador que el servidor, así la demo se comporta igual.
 * Si el negocio cargado no es el de ejemplo, el Taxónomo y el Redactor arman
 * una respuesta sencilla a partir de lo que escribió el dueño.
 *
 * Opciones por la dirección: ?velocidad=rapida (para las pruebas),
 * ?simular_fallo=1 (el primer intento del Estratega falla y se reintenta),
 * ?simular_fallo=siempre (todos los intentos del Estratega fallan) y
 * ?simular_fallo=ficha (la ficha del segundo producto falla hasta que el
 * dueño pide intentar de nuevo), ?simular_fallo=imagen (el modelo no
 * responde para la imagen del primer producto, y se usa la foto original) y
 * ?simular_fallo=textos (el modelo no responde al Maquetador, y los pies salen
 * de la plantilla), ?simular_fallo=fotos (la búsqueda de fotos al agregar un
 * producto no encuentra ninguna). ?ingreso muestra la pantalla de ingreso (ver acceso-demo.ts).
 */

const CLAVE = 'crearticulo:demo';
type SimularFallo = 'no' | 'una_vez' | 'siempre' | 'ficha' | 'imagen' | 'textos' | 'fotos';
const RESPUESTAS = [v1, v2, v3].map((r) => JSON.stringify(r));

interface EstadoDemo {
  alta: AltaNegocio | null;
  negocio: NegocioGuardado | null;
  ejecucion: EstadoCoordinador | null;
  pasos: PasoAgente[];
  marcas: Marca[];
  aprobaciones: { entidad: string; entidad_id: string; decision: string; comentario: string | null; created_at: string }[];
  fallos_simulados: number;
  reintentos_del_dueno: number;
  categorias: CategoriaGuardada[];
  /** Todas las versiones de cada ficha. */
  fichas: Ficha[];
  tags: Record<string, string[]>;
  /** producto_id → categoría que le dio el Taxónomo. */
  asignaciones: Record<string, string>;
  /** Todas las piezas del Diseñador, también las reemplazadas. */
  piezas: PiezaGuardada[];
  /** HU10: lo que escribió el Maquetador. */
  pies: PiesDePublicacion | null;
  /** HU10 c4: cada descarga con la versión de marca que se usó. */
  exportaciones: { tipo: string; ruta: string; marca_id: string; marca_version: number; created_at: string }[];
  /** US-CRE-21: fotos que "encontró" el Buscador de la demo. */
  imagenes_encontradas: ImagenEncontrada[];
  /** US-CRE-21: lo que dejó cada paso del Buscador (paso_id → salida). */
  salidas: Record<string, SalidaBuscador>;
  /** US-CRE-17: productos que el dueño quitó del catálogo. */
  retirados: string[];
  /** Costos de ejemplo de cada llamada: en la demo no se llama a ninguna API. */
  costos?: CostoDeLlamada[];
  /** Escenas de ejemplo: en la demo no se llama a Gemini ni se cobra nada. */
  escenas: EscenaGuardada[];
  /** Productos guardados sin imagen: producto_id → búsquedas de fotos de ejemplo. */
  busquedas_de_fotos?: Record<string, number>;
  /** Búsquedas de fotos al agregar un producto (aún sin guardar). */
  busquedas_para_nuevos?: number;
  /** US-CRE-22: las notas del dueño a sus piezas por plataforma. */
  calificaciones?: CalificacionDePieza[];
  /** El orden del catálogo que puso el dueño (ids). La lista interna no cambia. */
  orden?: string[];
  /** Precio e insignia que el dueño cambió en la etiqueta de cada producto. */
  etiquetas?: Record<string, EtiquetaDeProducto>;
  /** Las maquetas de flyer que el dueño descargó (solo estructura). */
  maquetas?: unknown[];
  /** Ya se buscaron las estructuras de internet de ejemplo. */
  inspiracion_buscada?: boolean;
}

const vacio = (): EstadoDemo => ({
  alta: null, negocio: null, ejecucion: null, pasos: [], marcas: [], aprobaciones: [], fallos_simulados: 0,
  reintentos_del_dueno: 0, categorias: [], fichas: [], tags: {}, asignaciones: {}, piezas: [], pies: null, exportaciones: [],
  imagenes_encontradas: [], salidas: {}, retirados: [], escenas: [],
});

/**
 * ¿El dueño cargó el negocio de ejemplo? Entonces valen las respuestas grabadas
 * del Taxónomo y el Redactor. Los productos que agregue después van al final y
 * usan las respuestas de respaldo.
 */
function esElNegocioDeEjemplo(alta: AltaNegocio): boolean {
  const nombres = negocioDeEjemplo.productos.map((p) => p.nombre);
  return alta.productos.length >= nombres.length && nombres.every((nombre, i) => alta.productos[i]?.nombre === nombre);
}

/** Clasificación sencilla para un negocio cualquiera: una sección por tipo. */
function clasificacionDeRespaldo(alta: AltaNegocio) {
  const servicios = alta.productos.some((p) => p.tipo === 'servicio');
  const productos = alta.productos.some((p) => p.tipo === 'producto');
  const secciones = [
    ...(productos ? [{ nombre: 'Productos', subcategorias: [] }] : []),
    ...(servicios ? [{ nombre: 'Servicios', subcategorias: [] }] : []),
  ];
  const rubro = normalizarTag(alta.negocio.rubro) || 'catálogo';
  return {
    secciones,
    productos: alta.productos.map((p, indice) => {
      const palabra = normalizarTag(p.nombre.split(/\s+/).find((w) => w.length > 3) ?? p.nombre);
      const tags = [...new Set([rubro, p.tipo, palabra, 'catálogo'])].slice(0, 4);
      return { indice, seccion: p.tipo === 'servicio' ? 'Servicios' : 'Productos', subcategoria: null, tags };
    }),
  };
}

/** Composición sencilla para un negocio cualquiera: la foto centrada, con un poco más de luz. */
function composicionDeRespaldo(feedback: string | undefined) {
  return {
    encuadre: { centro_x: 0.5, centro_y: 0.5, zoom: feedback ? 1 : 1.1 },
    ajustes: { brillo: 1.05, contraste: 1.03, saturacion: 1.05, calidez: 0 },
    fondo: 'fondo',
    nota: feedback ? 'Dejé el producto entero en el cuadro, como pediste.' : 'Centré la foto y le di un poco más de luz.',
    avisos: [],
  };
}

/** Ficha sencilla para un negocio cualquiera, marcada para que el dueño la revise. */
function fichaDeRespaldo(
  alta: AltaNegocio,
  indice: number,
  seccion: string | null,
  investigacion: ReturnType<typeof investigacionDelPaso> = null,
) {
  const producto = alta.productos[indice]!;
  const deLaPagina = (investigacion?.caracteristicas ?? []).slice(0, CARACTERISTICAS_MAXIMAS - 3);
  return {
    nombre: producto.nombre,
    descripcion: producto.notas_dueno?.trim() || `${producto.nombre}, de ${alta.negocio.nombre}. ${alta.negocio.frase}`,
    caracteristicas: [
      producto.tipo === 'servicio' ? `Servicio de ${alta.negocio.rubro.toLowerCase()}` : `Producto de ${alta.negocio.rubro.toLowerCase()}`,
      `Ofrecido por ${alta.negocio.nombre}`,
      `En la sección ${seccion ?? 'principal'} del catálogo`,
      ...deLaPagina,
    ],
    no_confirmados: [
      { dato: 'Toda la descripción', motivo: 'En el modo demo la ficha sale de una plantilla: revísala y complétala' },
      ...deLaPagina.map((dato) => ({ dato, motivo: `Lo encontramos en ${investigacion!.fuente.dominio}; confirma que es tu modelo` })),
    ],
  };
}

/** Una foto de ejemplo para la demo: un cuadro con el nombre del producto, sin pedir nada a internet. */
function fotoDeEjemplo(nombre: string, vista: string, color: string): string {
  const texto = `${nombre} · ${vista}`.replace(/[<>&"]/g, '').slice(0, 40);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${color}"/>`
    + `<text x="300" y="300" font-family="sans-serif" font-size="28" text-anchor="middle" fill="#fff">${texto}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function opciones() {
  const parametros = new URLSearchParams(globalThis.location?.search ?? '');
  return {
    pausa: parametros.get('velocidad') === 'rapida' ? 40 : 700,
    ingreso: parametros.get('ingreso'),
    simularFallo: ({ siempre: 'siempre', '1': 'una_vez', ficha: 'ficha', imagen: 'imagen', textos: 'textos', fotos: 'fotos' } as Record<string, SimularFallo>)[
      parametros.get('simular_fallo') ?? ''
    ] ?? 'no',
  };
}

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));
const ahora = () => new Date().toISOString();
const nuevoId = () => crypto.randomUUID();

export function crearServicioDemo(
  almacen: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage,
  ajustes: { pausa: number; simularFallo: SimularFallo; ingreso?: string | null } = opciones(),
): Servicio {
  let estado: EstadoDemo = (() => {
    try {
      return { ...vacio(), ...JSON.parse(almacen.getItem(CLAVE) ?? '{}') } as EstadoDemo;
    } catch {
      return vacio();
    }
  })();
  const oyentes = new Set<(s: Situacion) => void>();
  // Los recortes viven en la memoria de la página, como las fotos del modo demo.
  const recortes = new Map<string, string>();
  // Las fotos que el dueño sube después, también solo en la memoria de la página.
  const fotosSubidas = new Map<string, string>();
  const fotosConIa = new Map<string, string>();
  const { pausa, simularFallo } = ajustes;
  const enCurso = new Set<string>();
  const acceso = crearAccesoDemo(almacen, ajustes.ingreso ?? null);

  function emitir() {
    almacen.setItem(CLAVE, JSON.stringify({
      ...estado,
      // Las fotos son direcciones temporales del navegador: no sobreviven a una recarga.
      negocio: estado.negocio && {
        ...estado.negocio,
        logo_url: null,
        productos: estado.negocio.productos.map((p) => ({ ...p, foto_url: null })),
      },
    }));
    const situacion = foto();
    for (const oyente of oyentes) oyente(situacion);
  }

  function foto(): Situacion {
    return {
      ejecucion: estado.ejecucion && { ...estado.ejecucion },
      pasos: estado.pasos.map((p) => ({ ...p })),
      marcas: estado.marcas.map((m) => ({ ...m })),
      catalogo: {
        categorias: estado.categorias.map((c) => ({ ...c })),
        fichas: vigentes().map((f) => structuredClone(f)),
        tags: structuredClone(estado.tags),
      },
      piezas: piezasVigentes(estado.piezas).map((p) => {
        const copia = structuredClone(p);
        const escena = copia.composicion.escena && estado.escenas.find((e) => e.id === copia.composicion.escena!.id);
        return {
          ...copia,
          ...(copia.composicion.recorte ? { recorte_url: recortes.get(copia.composicion.recorte.ruta) ?? null } : {}),
          ...(escena ? { escena_url: escenaDeEjemplo(escena) } : {}),
        };
      }),
      pies: estado.pies && structuredClone(estado.pies),
      imagenes_encontradas: estado.imagenes_encontradas.map((i) => ({ ...i })),
      fotos_de_la_marca: Object.fromEntries(
        estado.imagenes_encontradas.filter((i) => i.estado === 'aprobada').map((i) => [i.producto_id, i.imagen_url]),
      ),
      busquedas: resultadosDeBusqueda(estado.pasos.map((p) => ({ ...p, salida: estado.salidas[p.id] }))),
      escenas: escenasPorProducto(),
      busquedas_de_fotos: { ...(estado.busquedas_de_fotos ?? {}) },
      fotos_subidas: Object.fromEntries(fotosSubidas),
      fotos_con_ia: Object.fromEntries(fotosConIa),
    };
  }

  /** Con la foto nueva de un producto, la imagen de catálogo según la etapa (como crearticulo-fotos). */
  function armarConFotoNueva(productoId: string): ResultadoDeFoto {
    const resultado = queHacerConFotoNueva(estado.ejecucion) ?? 'la_usara_el_disenador';
    if (resultado === 'rehaciendo') {
      aplicar({ tipo: 'pieza_rehacer', producto_id: productoId, comentario: COMENTARIO_DE_FOTO_NUEVA });
    } else {
      if (resultado === 'lista') {
        estado.piezas.push({
          id: nuevoId(), producto_id: productoId, aprobada: true, created_at: ahora(),
          composicion: composicionOriginal('original', 'Agregaste esta foto después de revisar las imágenes.'),
        });
      }
      emitir();
    }
    return resultado;
  }

  function escenasPorProducto() {
    const porProducto: Record<string, (EscenaGuardada & { url: string | null })[]> = {};
    for (const escena of estado.escenas) {
      (porProducto[escena.producto_id] ??= []).push({ ...escena, url: escena.ruta ? escenaDeEjemplo(escena) : null });
    }
    return porProducto;
  }

  /** La imagen de una escena de ejemplo: los colores de la marca y la inicial del producto, marcada como ejemplo. */
  function escenaDeEjemplo(escena: EscenaGuardada): string {
    const marca = estado.marcas.find((m) => m.estado === 'aprobada');
    const color = (rol: string, otro: string) => marca?.paleta.find((c) => c.rol === rol)?.hex ?? otro;
    const producto = estado.negocio?.productos.find((p) => p.id === escena.producto_id);
    const inicial = (producto?.nombre.trim().charAt(0) ?? '?').toUpperCase().replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
      + `<stop offset="0" stop-color="${color('fondo', '#F4F1EC')}"/><stop offset="1" stop-color="${color('acento', '#C9A27E')}"/></linearGradient></defs>`
      + `<rect width="400" height="400" fill="url(#g)"/><ellipse cx="200" cy="300" rx="120" ry="18" fill="#000" opacity=".12"/>`
      + `<circle cx="200" cy="200" r="95" fill="${color('primario', '#5B3A29')}"/>`
      + `<text x="200" y="232" font-size="96" text-anchor="middle" fill="#fff" font-family="sans-serif">${inicial}</text>`
      + `<text x="200" y="380" font-size="18" text-anchor="middle" fill="#1C1917" font-family="sans-serif">Escena de ejemplo</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function vigentes(): Ficha[] {
    const ultimas = new Map<string, Ficha>();
    for (const f of estado.fichas) {
      const actual = ultimas.get(f.producto_id);
      if (!actual || f.version > actual.version) ultimas.set(f.producto_id, f);
    }
    return [...ultimas.values()];
  }

  /** Lo que pidió el dueño a cada paso del Diseñador que mandó a rehacer. */
  const feedbackDe = new Map<string, string>();

  function nuevoPaso(agente: Agente, productoId: string | null = null, feedback?: string): PasoAgente {
    const paso: PasoAgente = {
      id: nuevoId(), agente, producto_id: productoId, estado: 'en_cola', intentos: 0, max_intentos: 3, created_at: ahora(),
    };
    estado.pasos.push(paso);
    if (feedback) feedbackDe.set(paso.id, feedback);
    return paso;
  }

  function aplicar(evento: Evento) {
    const vivo = estado.ejecucion && ['activa', 'espera_dueno'].includes(estado.ejecucion.estado) ? estado.ejecucion : null;
    const { estado: nuevo, acciones } = transicion(evento.tipo === 'iniciar' ? vivo : estado.ejecucion, evento);
    estado.ejecucion = nuevo;
    for (const accion of acciones) {
      if (accion.tipo === 'encolar') {
        void correr(nuevoPaso(accion.agente).id);
      } else if (accion.tipo === 'encolar_por_producto') {
        for (const producto of estado.negocio?.productos ?? []) {
          if (accion.solo_comerciales && !producto.es_comercial) continue;
          void correr(nuevoPaso(accion.agente, producto.id).id);
        }
      } else if (accion.tipo === 'encolar_producto') {
        void correr(nuevoPaso(accion.agente, accion.producto_id, accion.feedback).id);
      } else if (accion.tipo === 'reintentar' || accion.tipo === 'reintentar_fallidos') {
        for (const paso of estado.pasos) {
          if (paso.estado !== 'fallo') continue;
          if (accion.tipo === 'reintentar' && (paso.agente !== accion.agente || (accion.producto_id && paso.producto_id !== accion.producto_id))) continue;
          paso.estado = 'en_cola';
          if (accion.tipo === 'reintentar_fallidos') paso.intentos = 0;
          // Se lanza en el siguiente turno, cuando el intento fallido ya terminó.
          setTimeout(() => void correr(paso.id), 0);
        }
      }
    }
    emitir();
  }

  /** Igual que en el servidor: si dos pasos terminan juntos, el segundo no mueve nada. */
  function aplicarSinChoque(evento: Evento) {
    try {
      aplicar(evento);
    } catch (e) {
      if (!(e instanceof ErrorDeTransicion)) throw e;
    }
  }

  function actualizarPaso(id: string, cambios: Partial<PasoAgente>) {
    const paso = estado.pasos.find((p) => p.id === id);
    if (paso) Object.assign(paso, cambios);
    emitir();
    return paso;
  }

  /** Agentes que tienen respuesta en la demo. Los demás quedan en cola, como en el servidor. */
  const AGENTES_DE_LA_DEMO: Agente[] = ['estratega', 'taxonomo', 'buscador', 'redactor', 'disenador', 'maquetador'];

  async function correr(pasoId: string) {
    const paso = estado.pasos.find((p) => p.id === pasoId);
    if (!paso || !AGENTES_DE_LA_DEMO.includes(paso.agente) || enCurso.has(pasoId)) return;
    enCurso.add(pasoId);
    try {
      await esperar(pausa);
      if (paso.estado !== 'en_cola') return;
      paso.estado = 'trabajando';
      paso.intentos += 1;
      emitir();
      await esperar(pausa * 2);
      if (debeFallar(paso)) {
        estado.fallos_simulados += 1;
        actualizarPaso(pasoId, { estado: 'fallo', error: 'el servicio no respondió a tiempo' });
        aplicarSinChoque({
          tipo: 'paso_fallo', agente: paso.agente, producto_id: paso.producto_id ?? null,
          intentos: paso.intentos, max_intentos: paso.max_intentos, error: paso.error ?? undefined,
        });
        return;
      }
      if (paso.agente === 'estratega') await pasoDelEstratega(pasoId);
      else if (paso.agente === 'taxonomo') await pasoDelTaxonomo(pasoId);
      else if (paso.agente === 'disenador') await pasoDelDisenador(paso);
      else if (paso.agente === 'maquetador') await pasoDelMaquetador(paso);
      else if (paso.agente === 'buscador') await pasoDelBuscador(paso);
      else await pasoDelRedactor(paso);
      anotarCostoDeEjemplo(paso);
    } finally {
      enCurso.delete(pasoId);
    }
  }

  function debeFallar(paso: PasoAgente): boolean {
    if (paso.agente === 'estratega') {
      return simularFallo === 'siempre' || (simularFallo === 'una_vez' && estado.fallos_simulados === 0);
    }
    if (paso.agente === 'redactor' && simularFallo === 'ficha') {
      return paso.producto_id === estado.negocio?.productos[1]?.id && estado.reintentos_del_dueno === 0;
    }
    return false;
  }

  async function pasoDelTaxonomo(pasoId: string) {
    const alta = estado.alta!;
    const respuesta = esElNegocioDeEjemplo(alta) ? taxonomoGrabado : clasificacionDeRespaldo(alta);
    const aprobada = estado.marcas.find((m) => m.estado === 'aprobada');
    const { clasificacion } = await clasificarCatalogo(
      construirEntradaTaxonomo(alta.negocio, alta.productos, aprobada?.tono_voz),
      clienteGrabado([JSON.stringify(respuesta)]),
    );
    const { categorias, categoriaDe, tagsDe } = aplanarClasificacion(clasificacion);
    const idDe = new Map(categorias.map((c) => [c.clave, nuevoId()]));
    estado.categorias = categorias.map((c) => ({
      id: idDe.get(c.clave)!, nombre: c.nombre, orden: c.orden, padre_id: c.padre ? idDe.get(c.padre)! : null,
    }));
    estado.tags = {};
    estado.asignaciones = {};
    estado.negocio!.productos.forEach((p, i) => {
      estado.tags[p.id] = tagsDe.get(i) ?? [];
      estado.asignaciones[p.id] = idDe.get(categoriaDe.get(i)!)!;
    });
    actualizarPaso(pasoId, { estado: 'listo', error: null });
    aplicarSinChoque({ tipo: 'paso_listo', agente: 'taxonomo', pendientes: pendientesDeEstructura() });
  }

  /** Igual que en el servidor: las fichas esperan al Taxónomo y a todas las búsquedas. */
  function pendientesDeEstructura() {
    return estado.pasos.filter((p) => (p.agente === 'taxonomo' || p.agente === 'buscador') && p.estado !== 'listo').length;
  }

  /**
   * US-CRE-21: en la demo no se pide nada a internet. Con el enlace de la
   * marca, el Buscador deja dos fotos de ejemplo y datos de ejemplo con esa
   * página como fuente; sin enlace, avisa que falta.
   */
  async function pasoDelBuscador(paso: PasoAgente) {
    const indice = estado.negocio!.productos.findIndex((p) => p.id === paso.producto_id);
    const producto = estado.alta!.productos[indice]!;
    let salida: SalidaBuscador;
    if (producto.enlace_oficial) {
      const dominio = dominioDe(producto.enlace_oficial);
      const titulo = producto.marca_modelo ?? producto.nombre;
      salida = SalidaBuscador.parse({
        fuente: { url: producto.enlace_oficial, dominio, titulo },
        nombre_oficial: titulo,
        caracteristicas: [`Modelo ${titulo}`, 'Garantía del fabricante (dato de ejemplo de la demo)'],
        imagenes: 2,
        llamadas: 1,
      });
      const vistas: [string, string][] = [['frente', '#334155'], ['detalle', '#7c2d12']];
      for (const [vista, color] of vistas) {
        const imagen_url = fotoDeEjemplo(titulo, vista, color);
        if (estado.imagenes_encontradas.some((i) => i.producto_id === paso.producto_id && i.imagen_url === imagen_url)) continue;
        estado.imagenes_encontradas.push({
          id: nuevoId(), producto_id: paso.producto_id!, imagen_url, pagina_url: producto.enlace_oficial, pagina_titulo: titulo,
          dominio, origen: 'enlace_del_dueno', de_la_marca: true, estado: 'propuesta', created_at: ahora(),
        });
      }
    } else if (producto.marca_modelo && palabraDeMarca(producto.marca_modelo)) {
      // Sin enlace, la búsqueda con la marca y el modelo (Tavily en el servidor) trae la página de la marca y sus fotos.
      const marca = palabraDeMarca(producto.marca_modelo)!;
      const titulo = producto.marca_modelo;
      const pagina_url = `https://www.${marca}.com/productos/${titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
      const dominio = dominioDe(pagina_url);
      salida = SalidaBuscador.parse({
        fuente: { url: pagina_url, dominio, titulo },
        nombre_oficial: titulo,
        caracteristicas: [`Modelo ${titulo}`, 'Garantía del fabricante (dato de ejemplo de la demo)'],
        imagenes: 3,
        llamadas: 1,
        pedidos_de_busqueda: PEDIDOS_DE_BUSQUEDA_POR_PRODUCTO,
      });
      const vistas: [string, string][] = [['negro', '#111827'], ['blanco', '#9ca3af'], ['azul', '#1d4ed8']];
      for (const [vista, color] of vistas) {
        const imagen_url = fotoDeEjemplo(titulo, vista, color);
        if (estado.imagenes_encontradas.some((i) => i.producto_id === paso.producto_id && i.imagen_url === imagen_url)) continue;
        estado.imagenes_encontradas.push({
          id: nuevoId(), producto_id: paso.producto_id!, imagen_url, pagina_url, pagina_titulo: titulo,
          dominio, origen: 'buscador_web', de_la_marca: true, estado: 'propuesta', created_at: ahora(),
        });
      }
      anotarCosto({
        agente: 'buscador', servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic',
        costo_usd: costoDeTavily(CREDITOS_POR_BUSQUEDA), created_at: ahora(),
      });
    } else {
      salida = SalidaBuscador.parse({ motivo: 'Sin marca ni enlace: escribe la marca y el modelo, o pega la página del producto' });
    }
    estado.salidas[paso.id] = salida;
    actualizarPaso(paso.id, { estado: 'listo', error: null });
    aplicarSinChoque({ tipo: 'paso_listo', agente: 'buscador', pendientes: pendientesDeEstructura() });
  }

  function anotarCosto(costo: CostoDeLlamada) {
    (estado.costos ??= []).push(costo);
  }

  /**
   * Lo que suele usar cada paso en el servidor, para que la demo muestre la
   * cuenta de costos. Los textos van con la clave gratuita de Gemini: se
   * anotan con sus tokens típicos y costo 0.
   */
  function anotarCostoDeEjemplo(paso: PasoAgente) {
    if (paso.estado !== 'listo') return;
    const conMarca = paso.agente === 'estratega' || paso.agente === 'redactor' || paso.agente === 'maquetador';
    const modelo = conMarca ? 'gemini-3-flash-preview' : 'gemini-3.1-flash-lite';
    const tokens = { estratega: [1500, 2500], taxonomo: [1200, 800], buscador: [3500, 500], redactor: [2000, 2500], disenador: [1800, 600], maquetador: [1500, 1200] }[paso.agente as string] ?? [1000, 500];
    anotarCosto({
      agente: paso.agente, servicio: 'gemini', tipo: 'texto', modelo,
      costo_usd: costoDeTextoGemini({ modelo, tokens_entrada: tokens[0]!, tokens_salida: tokens[1]!, gratuita: true }),
      gratuita: true, created_at: ahora(),
    });
  }

  /** Lo último que encontró el Buscador para un producto, para el Redactor. */
  function investigacionDe(productoId: string) {
    const paso = [...estado.pasos].reverse().find((p) => p.agente === 'buscador' && p.producto_id === productoId && p.estado === 'listo');
    return paso ? investigacionDelPaso(estado.salidas[paso.id]) : null;
  }

  async function pasoDelRedactor(paso: PasoAgente) {
    const alta = estado.alta!;
    const indice = estado.negocio!.productos.findIndex((p) => p.id === paso.producto_id);
    const categoriaId = estado.asignaciones[paso.producto_id!] ?? null;
    const categoria = estado.categorias.find((c) => c.id === categoriaId);
    const padre = categoria?.padre_id ? estado.categorias.find((c) => c.id === categoria.padre_id) : null;
    const seccion = categoria ? (padre ? `${padre.nombre} > ${categoria.nombre}` : categoria.nombre) : null;
    const investigacion = investigacionDe(paso.producto_id!);
    const grabada = esElNegocioDeEjemplo(alta) ? redactorGrabado[indice] : undefined;
    const respuesta = grabada ?? fichaDeRespaldo(alta, indice, seccion, investigacion);
    const aprobada = estado.marcas.find((m) => m.estado === 'aprobada')!;
    const { ficha } = await escribirFicha(
      construirEntradaRedactor({
        negocio: alta.negocio, marca: aprobada, producto: alta.productos[indice]!, seccion, tags: estado.tags[paso.producto_id!],
        investigacion,
      }),
      clienteGrabado([JSON.stringify(respuesta)]),
    );
    const anteriores = estado.fichas.filter((f) => f.producto_id === paso.producto_id);
    estado.fichas.push({
      ...ficha, id: nuevoId(), producto_id: paso.producto_id!, version: versionSiguiente(anteriores),
      categoria_id: categoriaId, origen: 'agente', created_at: ahora(),
    });
    actualizarPaso(paso.id, { estado: 'listo', error: null });
    const pendientes = estado.pasos.filter((p) => p.agente === 'redactor' && p.estado !== 'listo').length;
    aplicarSinChoque({ tipo: 'paso_listo', agente: 'redactor', pendientes, producto_id: paso.producto_id });
  }

  async function pasoDelDisenador(paso: PasoAgente) {
    const alta = estado.alta!;
    const productos = estado.negocio!.productos;
    const indice = productos.findIndex((p) => p.id === paso.producto_id);
    const producto = productos[indice]!;
    const feedback = feedbackDe.get(paso.id);
    const aprobada = estado.marcas.find((m) => m.estado === 'aprobada')!;
    const entrada = construirEntradaDisenador({
      negocio: alta.negocio, marca: aprobada, producto: alta.productos[indice]!, feedback,
    });
    const respuesta = feedback
      ? (esElNegocioDeEjemplo(alta) ? disenadorGrabado.rehecha : composicionDeRespaldo(feedback))
      : ((esElNegocioDeEjemplo(alta) ? disenadorGrabado.piezas[indice] : undefined) ?? composicionDeRespaldo(undefined));
    // En la demo la foto no viaja al modelo: la respuesta ya está grabada.
    const tieneFoto = Boolean(producto.foto_url) || fotosSubidas.has(producto.id) || fotosConIa.has(producto.id) || estado.imagenes_encontradas.some((i) => i.producto_id === producto.id && i.estado === 'aprobada') || piezasVigentes(estado.piezas).some((p) => p.producto_id === producto.id && p.composicion.origen !== 'sin_foto');
    const falla = simularFallo === 'imagen' && indice === 0 && !feedback;
    const cliente = falla
      ? { async completar(): Promise<string> { throw new Error('el servicio de imágenes no respondió'); } }
      : clienteGrabado([JSON.stringify(respuesta)]);
    const { composicion } = tieneFoto
      ? await disenarPieza(entrada, { mime: 'image/jpeg', base64: '' }, cliente)
      : await disenarPieza(entrada, null, cliente);
    estado.piezas.push({ id: nuevoId(), producto_id: producto.id, composicion, aprobada: null, created_at: ahora() });
    feedbackDe.delete(paso.id);
    actualizarPaso(paso.id, { estado: 'listo', error: null });
    const pendientes = estado.pasos.filter((p) => p.agente === 'disenador' && p.estado !== 'listo').length;
    aplicarSinChoque({ tipo: 'paso_listo', agente: 'disenador', pendientes });
  }

  async function pasoDelMaquetador(paso: PasoAgente) {
    const alta = estado.alta!;
    const aprobada = estado.marcas.find((m) => m.estado === 'aprobada')!;
    const entrada = construirEntradaMaquetador({
      negocio: alta.negocio,
      marca: aprobada,
      categorias: estado.categorias,
      fichas: vigentes(),
      productos: estado.negocio!.productos,
      tags: estado.tags,
    });
    // Para otro negocio no hay respuesta grabada: los pies salen de la plantilla, como si el modelo no respondiera.
    const cliente = esElNegocioDeEjemplo(alta) && simularFallo !== 'textos'
      ? clienteGrabado([JSON.stringify(maquetadorGrabado)])
      : { async completar(): Promise<string> { throw new Error('el servicio no respondió a tiempo'); } };
    const { pies } = await escribirPies(entrada, cliente);
    estado.pies = pies;
    actualizarPaso(paso.id, { estado: 'listo', error: null });
    aplicarSinChoque({ tipo: 'paso_listo', agente: 'maquetador' });
  }

  async function pasoDelEstratega(pasoId: string) {
    if (!estado.alta) return;
    const delAgente = estado.marcas.filter((m) => m.origen === 'agente').length;
    const respuesta = RESPUESTAS[Math.min(delAgente, RESPUESTAS.length - 1)]!;
    const entrada = construirEntradaEstratega(estado.alta.negocio, estado.alta.productos, estado.marcas);
    const { propuesta } = await proponerMarca(entrada, clienteGrabado([respuesta]));
    agregarMarca(propuesta, 'agente');
    actualizarPaso(pasoId, { estado: 'listo', error: null });
    aplicar({ tipo: 'paso_listo', agente: 'estratega' as Agente });
  }

  // Si la página se recargó a mitad de un paso, se retoma.
  for (const paso of estado.pasos) {
    if (AGENTES_DE_LA_DEMO.includes(paso.agente) && (paso.estado === 'en_cola' || paso.estado === 'trabajando')) {
      paso.estado = 'en_cola';
      void correr(paso.id);
    }
  }

  function agregarMarca(propuesta: PropuestaMarca, origen: Marca['origen']): Marca {
    for (const m of estado.marcas) if (m.estado === 'propuesta') m.estado = 'rechazada';
    const marca: Marca = {
      ...propuesta,
      id: nuevoId(),
      negocio_id: estado.negocio!.id,
      version: versionSiguiente(estado.marcas),
      estado: 'propuesta',
      feedback: null,
      origen,
      created_at: ahora(),
    };
    estado.marcas.push(marca);
    return marca;
  }

  function registrar(entidadId: string, decision: string, comentario: string | null = null, entidad = 'marca') {
    estado.aprobaciones.push({ entidad, entidad_id: entidadId, decision, comentario, created_at: ahora() });
  }

  /** Igual que el coordinador: cada cambio del dueño es una versión nueva de la ficha, hecha a mano. */
  function nuevaVersionDeFicha(productoId: string, cambios: { contenido?: FichaContenido; categoria_id?: string }, comentario: string | null) {
    if (!fichasEditables(estado.ejecucion)) throw new Error('Las fichas se pueden editar cuando el Redactor ya las escribió');
    const anterior = vigentes().find((f) => f.producto_id === productoId);
    if (!anterior) throw new Error('Ese producto todavía no tiene ficha');
    const contenido = cambios.contenido ? FichaContenido.parse(cambios.contenido) : {
      nombre: anterior.nombre, descripcion: anterior.descripcion, caracteristicas: anterior.caracteristicas, no_confirmados: anterior.no_confirmados,
    };
    const nueva: Ficha = {
      ...structuredClone(contenido), id: nuevoId(), producto_id: productoId, version: anterior.version + 1,
      categoria_id: cambios.categoria_id ?? anterior.categoria_id, origen: 'manual', created_at: ahora(),
    };
    estado.fichas.push(nueva);
    registrar(nueva.id, 'editada', comentario, 'ficha');
    emitir();
  }

  function piezaVigente(piezaId: string): PiezaGuardada {
    if (estado.ejecucion?.etapa !== 'revision_imagenes') throw new Error('Las imágenes se revisan cuando el Diseñador terminó');
    const pieza = piezasVigentes(estado.piezas).find((p) => p.id === piezaId);
    if (!pieza) throw new Error('Esa imagen ya fue reemplazada por una más nueva');
    return pieza;
  }

  function decidirPieza(piezaId: string, decision: DecisionDePieza, comentario?: string) {
    const pieza = piezaVigente(piezaId);
    if (decision === 'aprobar') {
      pieza.aprobada = true;
      registrar(pieza.id, 'aprobada', null, 'pieza');
      emitir();
      return;
    }
    if (decision === 'usar_original') {
      if (pieza.composicion.origen === 'sin_foto') throw new Error('Este producto no tiene foto original');
      const nueva: PiezaGuardada = {
        id: nuevoId(), producto_id: pieza.producto_id, composicion: composicionOriginal('original'), aprobada: true, created_at: ahora(),
      };
      estado.piezas.push(nueva);
      registrar(nueva.id, 'restaurada', null, 'pieza');
      emitir();
      return;
    }
    const texto = comentario?.trim() ?? '';
    if (!texto) throw new Error('Cuéntanos qué cambiar en esta imagen');
    const evento = { tipo: 'pieza_rehacer' as const, producto_id: pieza.producto_id, comentario: texto };
    transicion(estado.ejecucion, evento);
    registrar(pieza.id, 'rechazada', texto, 'pieza');
    pieza.aprobada = false;
    aplicar(evento);
  }

  function propuestaPendiente(marcaId: string): Marca {
    const marca = estado.marcas.find((m) => m.id === marcaId);
    if (!marca) throw new Error('No encontré esa marca');
    if (marca.estado !== 'propuesta') throw new Error(`Esa versión ya está ${marca.estado}`);
    return marca;
  }

  const servicio: Servicio = {
    modo: 'demo',
    ...acceso,
    async salir() {
      estado = vacio();
      almacen.removeItem(CLAVE);
      acceso.cerrarSesion();
      emitir();
    },
    async negocioActual() {
      if (!estado.negocio) return null;
      // US-CRE-17: la lista interna no cambia (los pasos de la demo van por posición); solo se reparte al leerla.
      const fuera = new Set(estado.retirados);
      const etiquetas = estado.etiquetas ?? {};
      const posicion = new Map((estado.orden ?? []).map((id, i) => [id, i]));
      const todos = estado.negocio.productos
        .map((p, i) => ({ p: { ...p, ...(etiquetas[p.id] ?? {}) }, i }))
        .sort((a, b) => (posicion.get(a.p.id) ?? 1000 + a.i) - (posicion.get(b.p.id) ?? 1000 + b.i))
        .map(({ p }) => p);
      return {
        ...estado.negocio,
        productos: todos.filter((p) => !fuera.has(p.id)),
        retirados: todos.filter((p) => fuera.has(p.id)),
      };
    },
    async calificaciones() {
      return (estado.calificaciones ?? []).map((c) => ({ ...c }));
    },
    async calificarPieza(_negocioId, c) {
      const misma = (o: CalificacionDePieza) =>
        o.producto_id === c.producto_id && o.formato === c.formato && o.estructura === c.estructura;
      estado.calificaciones = [...(estado.calificaciones ?? []).filter((o) => !misma(o)), { ...c }];
      emitir();
    },
    async estructurasDelRubro() {
      // En la demo no hay otros negocios: solo cuentan las notas del dueño.
      return [];
    },
    async costos() {
      return (estado.costos ?? []).map((c) => ({ ...c }));
    },
    async crearNegocio(alta: AltaNegocio, fotos: FotosPorProducto, logo?: File | null) {
      const datos = AltaNegocio.parse(alta);
      if (logo) {
        datos.negocio.branding_previo = { colores: [], tipografias: [], ...datos.negocio.branding_previo, logo_ruta: `demo/branding/${logo.name}` };
      }
      estado = vacio();
      estado.alta = datos;
      estado.negocio = {
        id: nuevoId(),
        nombre: datos.negocio.nombre,
        frase: datos.negocio.frase,
        rubro: datos.negocio.rubro,
        moneda: datos.negocio.moneda,
        nivel_detalle: datos.nivel_detalle,
        redes: datos.negocio.redes_sociales,
        logo_url: logo && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(logo) : null,
        productos: datos.productos.map((p, i) => {
          const foto = fotos[i]?.[0];
          return {
            id: nuevoId(),
            tipo: p.tipo,
            nombre: p.nombre,
            precio: p.precio ?? null,
            foto_url: foto && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(foto) : null,
            es_comercial: p.es_comercial,
            marca_modelo: p.marca_modelo ?? null,
          };
        }),
      };
      aplicar({ tipo: 'iniciar' });
      return estado.negocio;
    },
    async subirLogo(_negocioId, logo) {
      if (!estado.negocio) throw new Error('Todavía no hay negocio');
      const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(logo) : null;
      estado.negocio.logo_url = url;
      if (estado.alta) {
        estado.alta.negocio.branding_previo = { colores: [], tipografias: [], ...estado.alta.negocio.branding_previo, logo_ruta: `demo/branding/${logo.name}` };
      }
      emitir();
      return url;
    },
    async cambiarEstadoDeProducto(_negocioId, productoId, nuevo) {
      if (!estado.negocio?.productos.some((p) => p.id === productoId)) throw new Error('No encontré ese producto');
      estado.retirados = nuevo === 'retirado'
        ? [...new Set([...estado.retirados, productoId])]
        : estado.retirados.filter((id) => id !== productoId);
      emitir();
    },
    async agregarProducto(_negocioId, nuevo) {
      if (!estado.negocio || !estado.alta) throw new Error('Todavía no hay negocio');
      if (!puedeAgregarProductos(estado.ejecucion)) {
        throw new Error(estado.ejecucion?.etapa === 'exportacion'
          ? 'Tu catálogo se está armando. Agrega el producto cuando termine.'
          : 'Todavía no se pueden agregar productos al catálogo');
      }
      if (estado.negocio.productos.length - estado.retirados.length >= PRODUCTOS_MAXIMOS) {
        throw new Error(`Por ahora el catálogo admite hasta ${PRODUCTOS_MAXIMOS} productos o servicios`);
      }
      const datos = leerProductoNuevo(nuevo);
      const categoria = nuevo.categoria_id ? estado.categorias.find((c) => c.id === nuevo.categoria_id) : null;
      if (nuevo.categoria_id && !categoria) throw new Error('No encontré esa sección');
      const producto = {
        id: nuevoId(),
        tipo: datos.tipo,
        nombre: datos.nombre,
        precio: datos.precio ?? null,
        foto_url: nuevo.foto
          ? (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(nuevo.foto) : null)
          : nuevo.foto_encontrada?.imagen_url
            ?? (nuevo.foto_con_ia ? fotoDeEjemplo(datos.nombre, 'creada con IA', '#6d28d9') : null),
        es_comercial: datos.es_comercial,
        marca_modelo: datos.es_comercial ? datos.marca_modelo ?? null : null,
        ...(!nuevo.foto && (nuevo.foto_encontrada || nuevo.foto_con_ia) ? { foto_ilustrativa: true } : {}),
        // Las otras fotos que eligió, como en el servidor, solo con una principal de internet.
        ...(!nuevo.foto && nuevo.foto_encontrada && nuevo.fotos_extra?.length ? {
          galeria: nuevo.fotos_extra.map((f) => ({
            url: f.imagen_url, dominio: f.dominio, pagina_url: f.pagina_url, fuente: f.fuente, licencia: f.licencia || null, autor: f.autor || null,
          })),
        } : {}),
      };
      if (!nuevo.foto && nuevo.foto_con_ia) await esperar(pausa);
      // Al final de las dos listas: los pasos de la demo van por posición.
      estado.alta.productos.push(datos);
      estado.negocio.productos.push(producto);
      // Como en el servidor, la sección que eligió el dueño la usa el Redactor.
      if (categoria) estado.asignaciones[producto.id] = categoria.id;
      aplicar({ tipo: 'producto_agregado', producto_id: producto.id, categoria_id: categoria?.id ?? null });
      return { ...producto };
    },
    async agregarProductos(negocioId, nuevos) {
      // Como en el servidor: uno que falla no detiene a los demás.
      return Promise.all(nuevos.map(async (nuevo) => {
        try {
          return { nombre: nuevo.nombre.trim(), producto: await servicio.agregarProducto(negocioId, nuevo) };
        } catch (e) {
          return { nombre: nuevo.nombre.trim(), error: (e as Error).message };
        }
      }));
    },
    async ordenarProductos(_negocioId, productoIds) {
      if (!estado.negocio) throw new Error('Todavía no hay negocio');
      estado.orden = [...productoIds];
      emitir();
    },
    async editarEtiqueta(_negocioId, productoId, etiqueta) {
      if (!estado.negocio?.productos.some((p) => p.id === productoId)) throw new Error('No encontré ese producto');
      const insignia = etiqueta.insignia?.trim().slice(0, LARGO_DE_INSIGNIA) || null;
      estado.etiquetas = { ...(estado.etiquetas ?? {}), [productoId]: { precio: etiqueta.precio, insignia } };
      emitir();
    },
    async guardarRedes(_negocioId, redes) {
      if (!estado.negocio) throw new Error('Todavía no hay negocio');
      const limpias = RedesSociales.parse(redes);
      estado.negocio.redes = limpias;
      if (estado.alta) estado.alta.negocio.redes_sociales = limpias;
      emitir();
      return limpias;
    },
    observar(_negocioId, alCambiar) {
      oyentes.add(alCambiar);
      alCambiar(foto());
      return () => oyentes.delete(alCambiar);
    },
    async reintentar() {
      estado.reintentos_del_dueno += 1;
      aplicar({ tipo: 'reintentar_fallidos' });
    },
    async aprobarMarca(_negocioId, marcaId) {
      const marca = propuestaPendiente(marcaId);
      transicion(estado.ejecucion, { tipo: 'marca_aprobada' });
      registrar(marca.id, 'aprobada');
      marca.estado = 'aprobada';
      aplicar({ tipo: 'marca_aprobada' });
    },
    async rechazarMarca(_negocioId, marcaId, comentario) {
      const marca = propuestaPendiente(marcaId);
      transicion(estado.ejecucion, { tipo: 'marca_rechazada', comentario });
      registrar(marca.id, 'rechazada', comentario.trim());
      marca.estado = 'rechazada';
      marca.feedback = comentario.trim();
      aplicar({ tipo: 'marca_rechazada', comentario });
    },
    async pedirOtraPropuesta() {
      transicion(estado.ejecucion, { tipo: 'pedir_otra_propuesta' });
      for (const m of estado.marcas) if (m.estado === 'propuesta') m.estado = 'rechazada';
      aplicar({ tipo: 'pedir_otra_propuesta' });
    },
    async guardarMarcaManual(_negocioId, propuesta) {
      if (!estado.ejecucion || !edicionManualDisponible(estado.ejecucion)) {
        throw new Error('La marca se ajusta a mano mientras espera tu aprobación');
      }
      transicion(estado.ejecucion, { tipo: 'marca_manual' });
      const marca = agregarMarca(propuesta, 'manual');
      registrar(marca.id, 'editada');
      aplicar({ tipo: 'marca_manual' });
    },
    async editarFicha(_negocioId, productoId, ficha) {
      nuevaVersionDeFicha(productoId, { contenido: ficha }, null);
    },
    async moverProducto(_negocioId, productoId, categoriaId) {
      const categoria = estado.categorias.find((c) => c.id === categoriaId);
      if (!categoria) throw new Error('No encontré esa sección');
      nuevaVersionDeFicha(productoId, { categoria_id: categoriaId }, `Movido a la sección ${categoria.nombre}`);
    },
    async crearSeccion(_negocioId, nombre) {
      const limpio = nombreDeSeccion(nombre);
      const igual = estado.categorias.find((c) => !c.padre_id && c.nombre.trim().toLowerCase() === limpio.toLowerCase());
      if (igual) return { ...igual };
      const orden = Math.max(-1, ...estado.categorias.filter((c) => !c.padre_id).map((c) => c.orden)) + 1;
      const nueva: CategoriaGuardada = { id: nuevoId(), nombre: limpio, orden, padre_id: null };
      estado.categorias.push(nueva);
      return { ...nueva };
    },
    async decidirImagenEncontrada(_negocioId, imagenId, decision: DecisionDeImagenEncontrada) {
      if (!imagenesEncontradasEditables(estado.ejecucion)) {
        throw new Error('Las fotos encontradas se deciden antes de que el Diseñador prepare las imágenes');
      }
      const imagen = estado.imagenes_encontradas.find((i) => i.id === imagenId);
      if (!imagen) throw new Error('No encontré esa foto');
      if (decision === 'usar') {
        // Una sola foto de la marca por producto: la anterior vuelve a quedar como propuesta.
        for (const otra of estado.imagenes_encontradas) {
          if (otra.producto_id === imagen.producto_id && otra.estado === 'aprobada') otra.estado = 'propuesta';
        }
        imagen.estado = 'aprobada';
        registrar(imagen.id, 'aprobada', null, 'imagen_encontrada');
      } else {
        imagen.estado = 'descartada';
        registrar(imagen.id, 'rechazada', null, 'imagen_encontrada');
      }
      emitir();
    },
    async fichasRevisadas() {
      aplicar({ tipo: 'fichas_revisadas' });
    },
    async decidirPieza(_negocioId, piezaId, decision, comentario) {
      decidirPieza(piezaId, decision, comentario);
    },
    async guardarRecorte(_negocioId, piezaId, cambio) {
      const pieza = piezasVigentes(estado.piezas).find((p) => p.id === piezaId);
      if (!pieza) throw new Error('No encontramos esa imagen. Recarga la página e intenta de nuevo.');
      if (!cambio) {
        delete pieza.composicion.recorte;
      } else if (cambio.restaurar) {
        if (!recortes.has(cambio.restaurar.ruta) || !cambio.restaurar.ruta.startsWith(`demo/${pieza.producto_id}/`)) {
          throw new Error('No pudimos volver a ese recorte. Recarga la página e intenta de nuevo.');
        }
        pieza.composicion.recorte = { ...cambio.restaurar };
      } else {
        let ruta = pieza.composicion.recorte?.ruta;
        let metodo = pieza.composicion.recorte?.metodo ?? 'rapido';
        if (cambio.png) {
          ruta = `demo/${pieza.producto_id}/recorte-${nuevoId()}.png`;
          recortes.set(ruta, URL.createObjectURL(cambio.png));
          metodo = cambio.metodo ?? 'rapido';
        }
        if (!ruta) throw new Error('Primero recorta la foto del producto.');
        const posicion = posicionAGuardar(cambio.posicion ?? (cambio.png ? undefined : pieza.composicion.recorte?.posicion));
        pieza.composicion.recorte = { ruta, fondo: cambio.fondo, metodo, ...(posicion ? { posicion } : {}) };
      }
      emitir();
    },
    async aprobarTodasLasPiezas() {
      if (estado.ejecucion?.etapa !== 'revision_imagenes') throw new Error('Las imágenes se revisan cuando el Diseñador terminó');
      for (const pieza of piezasVigentes(estado.piezas)) {
        if (pieza.aprobada !== null) continue;
        pieza.aprobada = true;
        registrar(pieza.id, 'aprobada', null, 'pieza');
      }
      emitir();
    },
    async imagenesRevisadas() {
      aplicar({
        tipo: 'imagenes_revisadas',
        por_decidir: piezasPorDecidir(piezasVigentes(estado.piezas)),
        // Una pieza que el dueño pidió rehacer, o la ficha y la pieza de un producto que agregó.
        rehaciendo: estado.pasos.filter((p) => (p.agente === 'disenador' || p.agente === 'redactor') && (p.estado === 'en_cola' || p.estado === 'trabajando')).length,
      });
    },
    async registrarExportacion(_negocioId, tipo, archivo) {
      if (!puedeExportar(estado.ejecucion)) throw new Error('El catálogo se descarga cuando esté terminado');
      const aprobada = estado.marcas.find((m) => m.estado === 'aprobada');
      if (!aprobada) throw new Error('El catálogo necesita una marca aprobada');
      estado.exportaciones.push({ tipo, ruta: archivo, marca_id: aprobada.id, marca_version: aprobada.version, created_at: ahora() });
      emitir();
      return { marca_version: aprobada.version };
    },
    async reanudar() {
      for (const paso of estado.pasos) if (paso.estado === 'en_cola') void correr(paso.id);
    },
    async modelosDisponibles() {
      // En la demo no hay clave de Gemini: se muestran los niveles como disponibles.
      return { rapido: { escenas: true }, detallado: { escenas: true }, maximo: { escenas: true } };
    },
    async entenderEncargo(texto, fotos) {
      // Sin modelo en la demo: el Jefe entiende con sus reglas.
      await new Promise((r) => setTimeout(r, pausa));
      return encargoConReglas(texto, fotos);
    },
    async entenderCambio(_negocioId, texto, contexto) {
      await new Promise((r) => setTimeout(r, Math.min(pausa, 400)));
      return cambioConReglas(texto, contexto);
    },
    async leerReferencia(_negocioId, imagen) {
      // Sin modelo en la demo: una de dos recetas grabadas, siempre la misma para la misma imagen.
      await new Promise((r) => setTimeout(r, pausa));
      let suma = 0;
      for (let i = 0; i < imagen.base64.length; i += 97) suma = (suma + imagen.base64.charCodeAt(i)) % 9973;
      return RECETAS_DE_DEMO[suma % RECETAS_DE_DEMO.length]!;
    },
    async guardarMaqueta(_negocioId, receta) {
      const firma = JSON.stringify(receta);
      estado.maquetas = [...(estado.maquetas ?? []).filter((m) => JSON.stringify(m) !== firma), receta].slice(-20);
      emitir();
    },
    async maquetasDelRubro() {
      // En la demo no hay otros negocios.
      return [];
    },
    async inspiracionDeInternet(_negocioId, buscar) {
      // Sin internet en la demo: las estructuras de ejemplo, sin costo.
      if (!buscar && !estado.inspiracion_buscada) return { inspiraciones: [], guardadas: false, costo_usd: COSTO_DE_INSPIRACION_USD, restantes: 3 };
      await new Promise((r) => setTimeout(r, pausa));
      estado.inspiracion_buscada = true;
      emitir();
      return {
        inspiraciones: RECETAS_DE_DEMO.map(({ descripcion: _d, ...receta }, i) => ({ receta, dominio: 'ejemplo de la demo', posicion: i + 1 })),
        guardadas: !buscar,
        costo_usd: 0,
        restantes: 3,
      };
    },
    async generarEscena(_negocioId, productoId, idea, nivelElegido, formato) {
      if (!estado.negocio?.productos.some((p) => p.id === productoId)) throw new Error('Ese producto no es de tu negocio');
      if (!estado.marcas.some((m) => m.estado === 'aprobada')) throw new Error('Primero aprueba tu marca: la escena usa sus colores y su estilo.');
      if (quedanEscenas(estado.escenas.filter((e) => e.producto_id === productoId)) === 0) {
        throw new Error('Este producto ya tiene 3 escenas, el máximo.');
      }
      await new Promise((r) => setTimeout(r, pausa));
      const nivel = nivelElegido ?? estado.negocio.nivel_detalle ?? NIVEL_POR_DEFECTO;
      estado.negocio.nivel_detalle = nivel;
      if (estado.alta) estado.alta.nivel_detalle = nivel;
      const id = nuevoId();
      estado.escenas.push({
        id, producto_id: productoId, estado: 'lista', ruta: `demo/${productoId}/escena-${id}.png`, idea: idea?.trim() || null,
        nivel, modelo: NIVELES[nivel].escenas.modelo, costo_usd: 0, formato: formato ?? 'catalogo', error: null, created_at: ahora(),
      });
      emitir();
    },
    async usarEscena(_negocioId, piezaId, escenaId) {
      const pieza = piezasVigentes(estado.piezas).find((p) => p.id === piezaId);
      if (!pieza) throw new Error('No encontramos esa imagen. Recarga la página e intenta de nuevo.');
      if (escenaId === null) {
        delete pieza.composicion.escena;
      } else {
        const escena = estado.escenas.find((e) => e.id === escenaId);
        if (!escena || escena.estado !== 'lista' || !escena.ruta || escena.producto_id !== pieza.producto_id) {
          throw new Error('Esa escena no está lista para usarse.');
        }
        pieza.composicion.escena = { id: escena.id, ruta: escena.ruta };
      }
      emitir();
    },
    async buscarFotos(_negocioId, productoId, consulta) {
      const producto = estado.negocio?.productos.find((p) => p.id === productoId);
      if (!producto || !estado.negocio) throw new Error('Ese producto no es de tu negocio');
      const hechas = estado.busquedas_de_fotos?.[productoId] ?? 0;
      if (quedanBusquedas(hechas) === 0) {
        throw new Error('Ya buscaste 3 veces fotos de este producto. Elige una de las encontradas o sube la tuya.');
      }
      await esperar(pausa);
      // En la demo no se busca en internet: fotos de ejemplo con lo que se buscó.
      const texto = consultaDeFotos(producto, estado.negocio.rubro, consulta);
      const vistas: [string, string][] = [['opción 1', '#0f766e'], ['opción 2', '#b45309'], ['opción 3', '#6d28d9']];
      for (const [vista, color] of vistas) {
        const imagen_url = fotoDeEjemplo(`${texto} ${hechas + 1}`, vista, color);
        estado.imagenes_encontradas.push({
          id: nuevoId(), producto_id: productoId, imagen_url, pagina_url: 'https://www.ejemplo.com/fotos', pagina_titulo: texto,
          dominio: 'www.ejemplo.com', origen: 'buscador_web', de_la_marca: false, estado: 'propuesta', created_at: ahora(),
        });
      }
      anotarCosto({
        agente: 'fotos', servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic',
        costo_usd: costoDeTavily(CREDITOS_POR_BUSQUEDA), created_at: ahora(),
      });
      (estado.busquedas_de_fotos ??= {})[productoId] = hechas + 1;
      emitir();
      return { encontradas: vistas.length, restantes: quedanBusquedas(hechas + 1), consulta: texto, descontada: true };
    },
    async buscarFotosParaNuevo(_negocioId, busqueda) {
      if (!estado.negocio) throw new Error('Todavía no hay negocio');
      if (!busqueda.nombre.trim()) throw new Error('Escribe el nombre para buscar su foto');
      await esperar(pausa);
      const consulta = consultaParaProductoNuevo(busqueda.nombre, busqueda.notas, estado.negocio.rubro, busqueda.consulta);
      const hechas = estado.busquedas_para_nuevos ?? 0;
      if (busquedasParaNuevosDeHoy(hechas) === 0) throw new Error('Hoy ya buscaste muchas fotos. Sube una foto tuya o créala con IA.');
      estado.busquedas_para_nuevos = hechas + 1;
      anotarCosto({
        agente: 'fotos', servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic',
        costo_usd: costoDeTavily(CREDITOS_POR_BUSQUEDA), created_at: ahora(),
      });
      emitir();
      const restantes = busquedasParaNuevosDeHoy(hechas + 1);
      if (simularFallo === 'fotos') return { fotos: [], consulta, restantes };
      // En la demo no se busca en internet: fotos de ejemplo con lo que se buscó.
      // Primero las que coinciden con el producto (Google) y después las fotos libres.
      const vistas: [string, string, FotoParaNuevo['fuente'], string, string][] = [
        ['opción 1', '#0f766e', 'serper', 'www.ejemplo.com', ''],
        ['opción 2', '#b45309', 'serper', 'www.ejemplo.com', ''],
        ['opción 3', '#6d28d9', 'pixabay', 'pixabay.com', LICENCIA_DE_PIXABAY],
        ['opción 4', '#be123c', 'openverse', 'www.flickr.com', 'CC BY 2.0'],
      ];
      return {
        consulta,
        restantes,
        fotos: vistas.map(([vista, color, fuente, dominio, licencia]) => ({
          imagen_url: fotoDeEjemplo(busqueda.nombre, vista, color), pagina_url: `https://${dominio}/fotos`,
          pagina_titulo: consulta, dominio, de_la_marca: false, fuente, licencia, autor: '',
        })),
      };
    },
    async usarFotoEncontrada(_negocioId, imagenId) {
      const imagen = estado.imagenes_encontradas.find((i) => i.id === imagenId);
      if (!imagen) throw new Error('No encontré esa foto');
      for (const otra of estado.imagenes_encontradas) {
        if (otra.producto_id === imagen.producto_id && otra.estado === 'aprobada') otra.estado = 'propuesta';
      }
      imagen.estado = 'aprobada';
      registrar(imagen.id, 'aprobada', null, 'imagen_encontrada');
      fotosConIa.delete(imagen.producto_id);
      return armarConFotoNueva(imagen.producto_id);
    },
    async subirFotoDeProducto(_negocioId, productoId, archivo) {
      const producto = estado.negocio?.productos.find((p) => p.id === productoId);
      if (!producto) throw new Error('Ese producto no es de tu negocio');
      const problema = problemaDeFotoSubida(archivo);
      if (problema) throw new Error(problema);
      // Como las fotos del alta: una dirección del navegador que no sobrevive a una recarga.
      fotosSubidas.set(productoId, typeof URL.createObjectURL === 'function' ? URL.createObjectURL(archivo) : fotoDeEjemplo(producto.nombre, 'tu foto', '#44403c'));
      for (const otra of estado.imagenes_encontradas) {
        if (otra.producto_id === productoId && otra.estado === 'aprobada') otra.estado = 'propuesta';
      }
      fotosConIa.delete(productoId);
      return armarConFotoNueva(productoId);
    },
    async elegirFotoDeInternet(_negocioId, productoId, foto) {
      if (!estado.negocio?.productos.some((p) => p.id === productoId)) throw new Error('Ese producto no es de tu negocio');
      await esperar(pausa / 2);
      for (const otra of estado.imagenes_encontradas) {
        if (otra.producto_id === productoId && otra.estado === 'aprobada') otra.estado = 'propuesta';
      }
      estado.imagenes_encontradas.push({
        id: nuevoId(), producto_id: productoId, imagen_url: foto.imagen_url, pagina_url: foto.pagina_url, pagina_titulo: foto.pagina_titulo,
        dominio: foto.dominio, origen: 'buscador_web', de_la_marca: foto.de_la_marca, estado: 'aprobada', created_at: ahora(),
      });
      fotosConIa.delete(productoId);
      emitir();
    },
    async usarEscenaComoFoto(_negocioId, escenaId) {
      const escena = estado.escenas.find((e) => e.id === escenaId);
      if (!escena || escena.estado !== 'lista' || !escena.ruta) throw new Error('Esa imagen todavía no está lista.');
      for (const otra of estado.imagenes_encontradas) {
        if (otra.producto_id === escena.producto_id && otra.estado === 'aprobada') otra.estado = 'propuesta';
      }
      fotosConIa.set(escena.producto_id, escenaDeEjemplo(escena));
      return armarConFotoNueva(escena.producto_id);
    },
  };
  return servicio;
}

/** Recetas grabadas para leer referencias en la demo, sin llamar a un modelo. */
const RECETAS_DE_DEMO: RecetaDeFlyer[] = [
  {
    plantilla: 'columna',
    fondo: { tono: 'oscuro', estilo: 'degradado' },
    posiciones: {
      titulo: { x: 0.06, y: 0.07, ancho: 0.6, alto: 0.16 },
      producto: { x: 0.42, y: 0.26, ancho: 0.54, alto: 0.5 },
      precio: { x: 0.06, y: 0.6, ancho: 0.34, alto: 0.15 },
    },
    decoraciones: [
      { figura: 'diagonal', x: 0, y: 0.82, ancho: 1, alto: 0.18 },
      { figura: 'puntos', x: 0.06, y: 0.3, ancho: 0.22, alto: 0.12 },
    ],
    precio: 'estallido',
    letras: { titulo: 'condensada', mayusculas: true },
    descripcion: 'Tomé el fondo oscuro, el título grande arriba a la izquierda, el producto a la derecha y el precio en una estrella de oferta.',
  },
  {
    plantilla: 'vitrina',
    fondo: { tono: 'claro', estilo: 'radial' },
    posiciones: {
      titulo: { x: 0.08, y: 0.06, ancho: 0.84, alto: 0.13 },
      producto: { x: 0.14, y: 0.22, ancho: 0.72, alto: 0.52 },
      precio: { x: 0.6, y: 0.62, ancho: 0.32, alto: 0.14 },
    },
    decoraciones: [
      { figura: 'circulo', x: 0.16, y: 0.22, ancho: 0.68, alto: 0.52 },
      { figura: 'ondas', x: 0.08, y: 0.8, ancho: 0.3, alto: 0.06 },
    ],
    precio: 'pastilla',
    letras: { titulo: 'redondeada', mayusculas: false },
    descripcion: 'Tomé el fondo claro, el producto al centro sobre un círculo de color y el precio en una pastilla al costado.',
  },
];
