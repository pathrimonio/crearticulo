import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as EventoDePuntero, type ReactNode } from 'react';
import { FONDOS_DE_RECORTE, NOMBRE_DE_FONDO, type InspiracionWeb, type PropuestaMarca, type RecetaDeFlyer, type RespuestaDeInspiracion } from '@crearticulo/agents';
import { disenoDeRecorte } from '@crearticulo/templates';
import { recortarProducto, type AvanceDelRecorte, type MetodoDeRecorte } from '../recorte/recortar.ts';
import { Aviso, BarraDeAvance, Boton } from '../componentes/ui.tsx';
import { BarraDeHistorial } from '../componentes/BarraDeHistorial.tsx';
import { useAtajosDeHistorial } from '../componentes/historial.ts';
import {
  FORMATOS_DE_FLYER,
  MEDIDA_DE_FLYER,
  NOMBRE_DE_FORMA,
  PLANTILLA,
  agregarTexto,
  armarDiseno,
  asegurarLogo,
  cambiarCapa,
  cambiarFormato,
  claveDeFlyer,
  conEscena,
  coloresDelFlyer,
  coloresParaElegir,
  DETALLE_DE_USO,
  disenoDelUso,
  escalarCapa,
  fondoDeMarcaDe,
  formaDelProducto,
  fuentesParaElegir,
  leerDiseno,
  moverCapa,
  NOMBRE_DE_USO,
  quitarCapa,
  reordenarCapa,
  sinEscena,
  sugerirDisenos,
  ponerDatos,
  TAMANO_MAXIMO_DE_TEXTO,
  TAMANO_MINIMO_DE_TEXTO,
  USOS,
  type Capa,
  type DatosDelFlyer,
  type DisenoDeFlyer,
  type FondoDeMarca,
  type FormaDelProducto,
  type FormatoDeFlyer,
  type Sugerencia,
  type Uso,
} from './diseno.ts';
import { disenoDesdeReceta, familiaDelRubro, NOMBRE_DE_FAMILIA, recetaDesdeDiseno, referenciasDelRubro, type Receta } from './referencias.ts';
import { capaEnPunto, cargarFuentes, cargarImagen, exportarFlyer, pintarFlyer, type Caja, type Imagen, type RecursosDelFlyer } from './dibujar.ts';

/** Un producto con todo lo que el flyer puede usar de él. */
export interface ProductoDelFlyer {
  id: string;
  nombre: string;
  precio: number | null;
  caracteristicas: string[];
  /** La foto del catálogo: la del dueño o la de la marca que lo fabrica (traída de la web). */
  fotoUrl: string | null;
  ilustrativa?: boolean;
  /** El producto ya recortado en la etapa de imágenes, si el dueño lo recortó. */
  recorteUrl: string | null;
  /** La escena con IA que el dueño eligió, si eligió una. */
  escenaUrl: string | null;
  /** El fondo de marca que eligió para su imagen, para que el perfil y la ficha arranquen con ese. */
  fondoDeMarca?: FondoDeMarca | null;
  /** La sección del catálogo, para la ficha. */
  categoria?: string | null;
}

export interface NegocioDelFlyer {
  id: string;
  nombre: string;
  frase: string;
  moneda: string;
  logoUrl: string | null | undefined;
  contacto: DatosDelFlyer['contacto'];
  /** El rubro, para ofrecer las referencias de diseño que le quedan. */
  rubro?: string | null;
}

/** Una imagen de referencia lista para mandarla al modelo. */
export interface ImagenDeReferencia {
  mime: 'image/jpeg';
  base64: string;
}

/** Lado mayor de la referencia que se manda: basta para leer el estilo y pesa poco. */
const LADO_DE_REFERENCIA = 1024;
/** Lado del logo que el dueño sube solo para sus diseños: nítido y liviano para el navegador. */
const LADO_DEL_LOGO = 512;
const claveDelLogo = (negocioId: string) => `crearticulo:logo-flyer:${negocioId}`;
const QUE_SE_DESCARGA: Record<Uso, string> = { perfil: 'imagen de perfil', flyer: 'flyer', catalogo: 'ficha del catálogo' };

type Origen = 'foto' | 'escena' | 'subida';
const NOMBRE_DE_ORIGEN: Record<Origen, string> = { foto: 'Foto del catálogo', escena: 'Escena con IA', subida: 'Imagen que subiste' };

interface Guardado {
  diseno: DisenoDeFlyer;
  origen: Origen;
  sinFondo: boolean;
}

const PASO = 20;

/**
 * El editor de flyers: la imagen del producto con el diseño de la marca, por
 * capas. Quita el fondo en el navegador (gratis), pone un fondo del negocio con
 * sus datos, y deja cambiar textos, tamaños, colores y fuentes. La varita
 * propone diseños según la forma del producto. Todo se dibuja en el navegador.
 */
export function EditorDeFlyer({ negocio, marca, productos, metodoDeRecorte, ocupado, alDescargar, alLeerReferencia, alPedirMaquetas, alPedirInspiracion, alGuardarMaqueta, usoInicial = 'flyer', titulo, etiqueta = 'Editor de flyers', productoElegido }: {
  negocio: NegocioDelFlyer;
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  productos: ProductoDelFlyer[];
  metodoDeRecorte: MetodoDeRecorte;
  ocupado: string | null;
  alDescargar: (producto: ProductoDelFlyer, formato: FormatoDeFlyer, armar: () => Promise<Blob>, uso: Uso) => void;
  /** Lee el estilo de una imagen de referencia (Gemini, clave gratuita). Sin esto no se ofrece subir una. */
  alLeerReferencia?: (imagen: ImagenDeReferencia) => Promise<RecetaDeFlyer>;
  /** Las maquetas de otros negocios del rubro (solo estructura), la más usada primero. */
  alPedirMaquetas?: () => Promise<{ receta: Receta; negocios: number }[]>;
  /** La estructura de los flyers mejor posicionados en internet para el rubro. */
  alPedirInspiracion?: (buscar: boolean) => Promise<RespuestaDeInspiracion>;
  /** Al descargar: guarda la maqueta (solo estructura) para sugerirla en el rubro. */
  alGuardarMaqueta?: (receta: Receta) => void;
  /** Para qué sale al abrir: la imagen de perfil, un flyer o la ficha del catálogo. */
  usoInicial?: Uso;
  /** El producto que se eligió fuera del editor (la tira de Imágenes). Con esto, el editor no muestra su propia lista de productos. */
  productoElegido?: string;
  titulo?: string;
  /** Nombre de la sección para lectores de pantalla (hay un editor en imágenes y otro en descargas). */
  etiqueta?: string;
}) {
  const [uso, setUso] = useState<Uso>(usoInicial);
  const idDelUso = useId();
  /** El logo que el dueño subió solo para sus diseños, en lugar del de su negocio. */
  const [logoPropio, setLogoPropio] = useState<string | null>(() => {
    try {
      return localStorage.getItem(claveDelLogo(negocio.id));
    } catch {
      return null;
    }
  });
  const logoUrl = logoPropio ?? negocio.logoUrl ?? null;
  const [productoPropio, setProductoId] = useState(productos[0]?.id ?? '');
  const productoId = productoElegido ?? productoPropio;
  const producto = productos.find((p) => p.id === productoId) ?? productos[0];
  const [origen, setOrigen] = useState<Origen>('foto');
  const [sinFondo, setSinFondo] = useState(false);
  const [subida, setSubida] = useState<string | null>(null);
  /** Las versiones sin fondo que ya se hicieron, por imagen. */
  const [recortes, setRecortes] = useState<Record<string, string>>({});
  const [quitando, setQuitando] = useState<AvanceDelRecorte | null>(null);
  const [imagenes, setImagenes] = useState<{ producto: Imagen | null; foto: Imagen | null; logo: Imagen | null }>({ producto: null, foto: null, logo: null });
  const [diseno, setDisenoGuardado] = useState<DisenoDeFlyer | null>(null);
  const disenoActual = useRef<DisenoDeFlyer | null>(null);
  /** De qué producto es cada diseño, para no guardar el de uno con la clave de otro al cambiar de producto. */
  const duenoDelDiseno = useRef(new WeakMap<DisenoDeFlyer, string>());
  const setDiseno = useCallback((d: DisenoDeFlyer | null) => {
    disenoActual.current = d;
    setDisenoGuardado(d);
  }, []);
  const [historial, setHistorial] = useState<DisenoDeFlyer[]>([]);
  /** Lo que se deshizo, para rehacerlo. Un cambio nuevo lo borra. */
  const [futuro, setFuturo] = useState<DisenoDeFlyer[]>([]);
  const contenedor = useRef<HTMLElement | null>(null);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [sugerencias, setSugerencias] = useState<{ forma: FormaDelProducto; lista: Sugerencia[] } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lienzo = useRef<HTMLCanvasElement | null>(null);
  const cajas = useRef<Record<string, Caja>>({});
  const [cajasVisibles, setCajasVisibles] = useState<Record<string, Caja>>({});
  const arrastre = useRef<{ id: string; x: number; y: number; modo: 'mover' | 'tamano'; ancho: number } | null>(null);
  const [fuentesListas, setFuentesListas] = useState(0);
  /** La imagen de referencia que subió el dueño, para verla al lado de su flyer. */
  const [referenciaSubida, setReferenciaSubida] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  // Sugerencias que llegan solas: maquetas de otros negocios del rubro y estructuras de internet.
  const [maquetas, setMaquetas] = useState<{ receta: Receta; negocios: number }[]>([]);
  const [internet, setInternet] = useState<EstadoDeInternet>({ inspiraciones: [], costo: null, restantes: null, buscando: false, error: null, guardadas: false });
  useEffect(() => {
    let vigente = true;
    void alPedirMaquetas?.().then((m) => vigente && setMaquetas(m)).catch(() => undefined);
    void alPedirInspiracion?.(false).then((r) => vigente && setInternet((antes) => ({ ...antes, inspiraciones: r.inspiraciones, costo: r.costo_usd, restantes: r.restantes, guardadas: r.guardadas }))).catch(() => undefined);
    return () => { vigente = false; };
    // Una vez por negocio: las sugerencias del rubro no cambian con el producto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [negocio.id]);
  async function buscarEnInternet() {
    if (!alPedirInspiracion) return;
    setInternet((antes) => ({ ...antes, buscando: true, error: null }));
    try {
      const r = await alPedirInspiracion(true);
      setInternet({ inspiraciones: r.inspiraciones, costo: r.costo_usd, restantes: r.restantes, buscando: false, error: r.inspiraciones.length === 0 ? 'No encontramos flyers que se puedan leer para tu rubro. Prueba más tarde.' : null, guardadas: r.guardadas });
    } catch (e) {
      setInternet((antes) => ({ ...antes, buscando: false, error: (e as Error).message }));
    }
  }

  const datos = useMemo<DatosDelFlyer | null>(() => producto ? {
    negocio: { nombre: negocio.nombre, frase: negocio.frase, moneda: negocio.moneda, tieneLogo: Boolean(logoUrl) },
    marca,
    producto: {
      nombre: producto.nombre, precio: producto.precio, caracteristicas: producto.caracteristicas, ilustrativa: origen === 'foto' && producto.ilustrativa,
      ...(producto.categoria ? { categoria: producto.categoria } : {}),
    },
    contacto: negocio.contacto,
  } : null, [producto, negocio, marca, origen, logoUrl]);
  /** De qué producto y uso es un diseño: cada uso se guarda aparte. */
  const duenoActual = producto ? `${producto.id}:${uso}` : '';
  const fondoInicial: FondoDeMarca = producto?.fondoDeMarca ?? 'formas';
  const colores = useMemo(() => coloresDelFlyer(marca), [marca]);
  const familia = familiaDelRubro(negocio.rubro, producto?.nombre);

  // Las imágenes que se pueden usar para este producto.
  const urlDeOrigen = (o: Origen): string | null => (o === 'foto' ? producto?.fotoUrl ?? null : o === 'escena' ? producto?.escenaUrl ?? null : subida);
  const claveDeRecorte = `${producto?.id}:${origen}:${origen === 'subida' ? subida : ''}`;
  const recorteDisponible = recortes[claveDeRecorte] ?? (origen === 'foto' ? producto?.recorteUrl ?? null : null);
  const base = urlDeOrigen(origen);
  const urlDelProducto = sinFondo && recorteDisponible ? recorteDisponible : base;
  const origenes = (['foto', 'escena', 'subida'] as const).filter((o) => o === 'subida' || urlDeOrigen(o));

  // Al cambiar de producto: el diseño guardado en este navegador, o uno nuevo con la varita.
  useEffect(() => {
    if (!producto) return;
    setSeleccion(null);
    setHistorial([]);
    setFuturo([]);
    setSugerencias(null);
    setError(null);
    setSubida(null);
    let guardado: Guardado | null = null;
    try {
      const texto = localStorage.getItem(claveDeFlyer(negocio.id, producto.id, uso));
      const valor = texto ? (JSON.parse(texto) as Partial<Guardado>) : null;
      const leido = valor?.diseno ? leerDiseno(JSON.stringify(valor.diseno)) : null;
      if (leido && valor && (leido.uso ?? 'flyer') === uso) guardado = { diseno: leido, origen: valor.origen === 'escena' && producto.escenaUrl ? 'escena' : 'foto', sinFondo: Boolean(valor.sinFondo) };
    } catch {
      guardado = null;
    }
    if (guardado) {
      setOrigen(guardado.origen);
      setSinFondo(guardado.sinFondo && (guardado.origen !== 'foto' || Boolean(producto.recorteUrl)));
      duenoDelDiseno.current.set(guardado.diseno, duenoActual);
      setDiseno(guardado.diseno);
    } else {
      setOrigen(producto.fotoUrl || !producto.escenaUrl ? 'foto' : 'escena');
      setSinFondo(Boolean(producto.recorteUrl));
      setDiseno(null);
    }
  }, [producto?.id, negocio.id, uso]);

  // Carga la imagen del producto, la foto completa y el logo.
  useEffect(() => {
    let vigente = true;
    void Promise.all([
      urlDelProducto ? cargarImagen(urlDelProducto).catch(() => null) : Promise.resolve(null),
      base && base !== urlDelProducto ? cargarImagen(base).catch(() => null) : Promise.resolve(null),
      logoUrl ? cargarImagen(logoUrl).catch(() => null) : Promise.resolve(null),
    ]).then(([imagenProducto, foto, logo]) => {
      if (!vigente) return;
      setImagenes({ producto: imagenProducto, foto: foto ?? imagenProducto, logo });
    });
    return () => { vigente = false; };
  }, [urlDelProducto, base, logoUrl]);

  const formaActual = useCallback((): FormaDelProducto => {
    const imagen = imagenes.producto;
    if (!imagen) return 'cuadrado';
    const [ancho, alto] = 'naturalWidth' in imagen ? [imagen.naturalWidth, imagen.naturalHeight] : [imagen.width, imagen.height];
    return formaDelProducto(ancho, alto);
  }, [imagenes.producto]);

  // Un producto sin diseño guardado arranca con lo primero que propone la varita.
  useEffect(() => {
    // Se mira la referencia y no el estado: si en esta misma vuelta se leyó el
    // diseño guardado, todavía no llegó al estado y no hay que pisarlo.
    if (diseno || disenoActual.current || !datos || (urlDelProducto && !imagenes.producto)) return;
    const conFondo = !(sinFondo && recorteDisponible);
    const inicial = uso === 'flyer'
      ? sugerirDisenos(formaActual(), 'post', datos, { conFondo, escena: origen === 'escena' })[0]!.diseno
      : conLaImagen(disenoDelUso(uso, datos, { conFondo, fondoDeMarca: fondoInicial }));
    if (producto) duenoDelDiseno.current.set(inicial, duenoActual);
    setDiseno(inicial);
  }, [diseno, datos, imagenes.producto, urlDelProducto]);

  // Guarda el diseño en este navegador, para seguir después. Se espera un poco
  // entre cambios (al arrastrar llegan muchos), pero lo pendiente se escribe
  // igual si la pantalla se cierra o se recarga antes.
  const pendiente = useRef<{ clave: string; valor: string } | null>(null);
  const escribirPendiente = useCallback(() => {
    const p = pendiente.current;
    pendiente.current = null;
    if (!p) return;
    try {
      localStorage.setItem(p.clave, p.valor);
    } catch {
      // Sin espacio en el navegador: el diseño sigue en pantalla, solo no se guarda.
    }
  }, []);
  useEffect(() => {
    if (!diseno || !producto || duenoDelDiseno.current.get(diseno) !== duenoActual) return;
    const clave = claveDeFlyer(negocio.id, producto.id, uso);
    if (pendiente.current && pendiente.current.clave !== clave) escribirPendiente();
    pendiente.current = {
      clave,
      valor: JSON.stringify({ diseno, origen: origen === 'subida' ? 'foto' : origen, sinFondo } satisfies Guardado),
    };
    const reloj = setTimeout(escribirPendiente, 400);
    return () => clearTimeout(reloj);
  }, [diseno, origen, sinFondo, producto?.id, negocio.id, uso]);
  useEffect(() => {
    window.addEventListener('pagehide', escribirPendiente);
    return () => {
      window.removeEventListener('pagehide', escribirPendiente);
      escribirPendiente();
    };
  }, [escribirPendiente]);

  // Carga las fuentes que usa el diseño y repinta cuando llegan.
  const fuentesDelDiseno = diseno?.capas.map((c) => (c.tipo === 'texto' ? `${c.fuente}:${c.peso}` : '')).join('|') ?? '';
  useEffect(() => {
    if (!diseno) return;
    let vigente = true;
    void cargarFuentes(diseno).then(() => vigente && setFuentesListas((n) => n + 1));
    return () => { vigente = false; };
  }, [fuentesDelDiseno]);

  const recursos = useMemo<RecursosDelFlyer>(() => ({
    marca,
    producto: imagenes.producto,
    productoSinFondo: Boolean(sinFondo && recorteDisponible),
    foto: imagenes.foto,
    logo: imagenes.logo,
    nombreDelNegocio: negocio.nombre,
    colores,
  }), [marca, imagenes, sinFondo, recorteDisponible, negocio.nombre, colores]);

  // Pinta la vista previa en cada cambio.
  useEffect(() => {
    const c = lienzo.current;
    if (!c || !diseno) return;
    const marco = requestAnimationFrame(() => {
      const ctx = c.getContext('2d');
      if (!ctx) return;
      cajas.current = pintarFlyer(ctx, diseno, recursos);
      setCajasVisibles(cajas.current);
    });
    return () => cancelAnimationFrame(marco);
  }, [diseno, recursos, fuentesListas]);

  /** Un cambio que se puede deshacer. El diseño vigente va en una referencia para que dos arrastres seguidos no se pisen. */
  const aplicar = useCallback((cambio: (d: DisenoDeFlyer) => DisenoDeFlyer, conHistorial = true) => {
    const actual = disenoActual.current;
    if (!actual) return;
    const nuevo = cambio(actual);
    if (nuevo === actual) return;
    const dueno = duenoDelDiseno.current.get(actual);
    if (dueno) duenoDelDiseno.current.set(nuevo, dueno);
    disenoActual.current = nuevo;
    setDiseno(nuevo);
    if (conHistorial) {
      setHistorial((h) => [...h.slice(-29), actual]);
      setFuturo([]);
    }
  }, []);

  function deshacer() {
    const anterior = historial[historial.length - 1];
    const actual = disenoActual.current;
    if (!anterior || !actual) return;
    disenoActual.current = anterior;
    setDiseno(anterior);
    setHistorial(historial.slice(0, -1));
    setFuturo((f) => [...f, actual]);
  }

  function rehacer() {
    const siguiente = futuro[futuro.length - 1];
    const actual = disenoActual.current;
    if (!siguiente || !actual) return;
    disenoActual.current = siguiente;
    setDiseno(siguiente);
    setFuturo(futuro.slice(0, -1));
    setHistorial((h) => [...h.slice(-29), actual]);
  }

  useAtajosDeHistorial(contenedor, { deshacer, rehacer });
  // Suprimir o Retroceso elimina la capa elegida, como en Canva.
  const eliminarConTecla = useRef<() => void>(() => undefined);
  useEffect(() => {
    let activo = false;
    const marcar = (e: Event) => {
      activo = Boolean(contenedor.current && e.target instanceof Node && contenedor.current.contains(e.target));
    };
    const teclear = (e: KeyboardEvent) => {
      if (!activo || e.defaultPrevented || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
      const objetivo = e.target as HTMLElement | null;
      if (objetivo && (objetivo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(objetivo.tagName))) return;
      e.preventDefault();
      eliminarConTecla.current();
    };
    document.addEventListener('pointerdown', marcar, true);
    document.addEventListener('focusin', marcar, true);
    window.addEventListener('keydown', teclear);
    return () => {
      document.removeEventListener('pointerdown', marcar, true);
      document.removeEventListener('focusin', marcar, true);
      window.removeEventListener('keydown', teclear);
    };
  }, []);

  if (!producto || !datos) return null;
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[diseno?.formato ?? 'post'];
  const capa = diseno?.capas.find((c) => c.id === seleccion) ?? null;

  function aFlyer(e: EventoDePuntero<HTMLElement>) {
    const r = lienzo.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function tocar(e: EventoDePuntero<HTMLCanvasElement>) {
    if (!diseno) return;
    const p = aFlyer(e);
    const id = capaEnPunto(diseno, cajas.current, p.x, p.y);
    setSeleccion(id);
    const elegida = diseno.capas.find((c) => c.id === id);
    if (!id || !elegida || elegida.tipo === 'fondo') return;
    setHistorial((h) => [...h.slice(-29), disenoActual.current ?? diseno]);
    setFuturo([]);
    arrastre.current = { id, x: p.x, y: p.y, modo: 'mover', ancho: cajas.current[id]?.ancho ?? 1 };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function tomarEsquina(e: EventoDePuntero<HTMLButtonElement>) {
    if (!diseno || !seleccion) return;
    const p = aFlyer(e);
    setHistorial((h) => [...h.slice(-29), disenoActual.current ?? diseno]);
    setFuturo([]);
    arrastre.current = { id: seleccion, x: p.x, y: p.y, modo: 'tamano', ancho: Math.max(20, cajas.current[seleccion]?.ancho ?? 100) };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  }

  function arrastrar(e: EventoDePuntero<HTMLElement>) {
    const a = arrastre.current;
    if (!a) return;
    const p = aFlyer(e);
    if (a.modo === 'mover') {
      aplicar((d) => moverCapa(d, a.id, p.x - a.x, p.y - a.y), false);
      arrastre.current = { ...a, x: p.x, y: p.y };
    } else {
      const factor = Math.max(0.2, (a.ancho + (p.x - a.x)) / a.ancho);
      aplicar((d) => escalarCapa(d, a.id, factor), false);
      arrastre.current = { ...a, x: p.x, y: p.y, ancho: a.ancho * factor };
    }
  }

  function soltar() {
    arrastre.current = null;
  }

  function usarSugerencia(s: Sugerencia) {
    aplicar(() => s.diseno);
    setSugerencias(null);
    setSeleccion(null);
    setAviso(`Usaste el diseño ${s.nombre}. Toca cualquier parte del flyer para cambiarla.`);
  }

  /** Arma el flyer con la composición de una referencia y la marca del negocio. */
  function usarReceta(receta: Receta, mensaje: string, conNotas: boolean) {
    const { diseno: nuevo, notas } = disenoDesdeReceta(receta, diseno?.formato ?? 'post', datos!, { conFondo: !(sinFondo && recorteDisponible) });
    aplicar(() => conLaImagen(nuevo));
    setSugerencias(null);
    setSeleccion(null);
    setAviso([mensaje, ...(conNotas ? notas : [])].join(' '));
  }

  async function subirReferencia(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo || !alLeerReferencia) return;
    if (!archivo.type.startsWith('image/')) {
      setError('Ese archivo no es una imagen. Sube el flyer de referencia en JPG, PNG o WebP.');
      return;
    }
    setError(null);
    setLeyendo(true);
    try {
      const imagen = await achicarImagen(archivo, LADO_DE_REFERENCIA);
      if (referenciaSubida) URL.revokeObjectURL(referenciaSubida);
      setReferenciaSubida(URL.createObjectURL(archivo));
      const receta = await alLeerReferencia(imagen);
      usarReceta(receta, `${receta.descripcion} Todo va con los colores, el logo y los datos de tu negocio.`, true);
    } catch (err) {
      setError((err as Error).message || 'No pudimos leer el estilo de esa imagen. Prueba con otra.');
    } finally {
      setLeyendo(false);
    }
  }

  function abrirVarita() {
    const forma = formaActual();
    setSugerencias({ forma, lista: sugerirDisenos(forma, diseno?.formato ?? 'post', datos!, { conFondo: !(sinFondo && recorteDisponible), escena: origen === 'escena' }) });
  }

  async function quitarFondo() {
    if (!base) return;
    setError(null);
    setQuitando({ progreso: null, texto: 'Preparando…' });
    try {
      const { png, aviso: avisoDelRecorte } = await recortarProducto(base, { metodo: metodoDeRecorte, alAvanzar: setQuitando });
      const url = URL.createObjectURL(png);
      setRecortes((r) => ({ ...r, [claveDeRecorte]: url }));
      ponerSinFondo(true);
      setAviso(avisoDelRecorte ?? 'Listo: quitamos el fondo. Ahora tu producto va sobre el fondo de tu marca.');
    } catch (e) {
      setError((e as Error).message || 'No pudimos quitar el fondo de esta imagen. Prueba con otra donde el producto se distinga del fondo.');
    } finally {
      setQuitando(null);
    }
  }

  /** Con o sin fondo: el producto flota con sombra o va enmarcado como foto. */
  function ponerSinFondo(valor: boolean) {
    setSinFondo(valor);
    aplicar((d) => ({
      ...d,
      capas: d.capas.map((c) => (c.tipo === 'producto' ? { ...sinEscena(c), marco: valor ? null : colores.fondo, sombra: valor } : c)),
    }));
  }

  /** Con la escena con IA elegida, la imagen va de borde a borde y sin marco. */
  const conLaImagen = (d: DisenoDeFlyer, o: Origen = origen) => (o === 'escena' ? conEscena(d) : d);

  function subirImagen(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      setError('Ese archivo no es una imagen. Sube una foto en JPG, PNG o WebP.');
      return;
    }
    setSubida(URL.createObjectURL(archivo));
    setOrigen('subida');
    ponerSinFondo(false);
  }

  function elegirOrigen(o: Origen) {
    if (o === origen) return;
    setOrigen(o);
    if (o === 'escena') {
      // La escena ya trae su ambiente: en un flyer va de borde a borde (plantilla
      // Foto); en el perfil y la ficha llena el espacio de la imagen. Sin marco blanco.
      setSinFondo(false);
      const sinAviso = datos ? { ...datos, producto: { ...datos.producto, ilustrativa: false } } : null;
      aplicar((d) => (uso === 'flyer' && sinAviso
        ? conEscena(armarDiseno('foto', d.formato, sinAviso, { conFondo: true }))
        : conEscena(d)));
      setSeleccion(null);
      if (uso === 'flyer') setAviso('Pusimos tu escena de borde a borde. Si preferías el diseño anterior, toca Deshacer.');
      return;
    }
    const tieneRecorte = o === 'foto' && Boolean(producto?.recorteUrl);
    ponerSinFondo(tieneRecorte);
  }

  /** Al rearmar, el perfil y la ficha conservan el fondo de marca que tienen. */
  const opcionesDe = (d: DisenoDeFlyer) => ({ conFondo: !(sinFondo && recorteDisponible), fondoDeMarca: fondoDeMarcaDe(d) ?? fondoInicial });

  /** El diseño elegido tal como venía, sin los cambios del dueño. Se puede deshacer. */
  function volverAlOriginal() {
    aplicar((d) => {
      const original = conLaImagen(armarDiseno(d.plantilla, d.formato, datos!, opcionesDe(d)));
      return JSON.stringify(original) === JSON.stringify(d) ? d : original;
    });
    setSeleccion(null);
  }

  function refrescarDatos() {
    aplicar((d) => conLaImagen(ponerDatos(d, datos!, opcionesDe(d))));
    setAviso('Pusimos otra vez el nombre, el precio y los contactos de tu negocio en los textos.');
  }

  const cambiar = (cambio: Partial<Capa>) => capa && aplicar((d) => cambiarCapa(d, capa.id, cambio));
  const formato = diseno?.formato ?? 'post';
  const clave = `${uso}-${producto.id}-${formato}`;

  function elegirUso(nuevo: Uso) {
    if (nuevo === uso) return;
    escribirPendiente();
    setSeleccion(null);
    setSugerencias(null);
    setHistorial([]);
    setFuturo([]);
    setDiseno(null);
    setUso(nuevo);
  }

  async function subirLogo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      setError('Ese archivo no es una imagen. Sube tu logo en PNG, JPG o WebP.');
      return;
    }
    setError(null);
    try {
      const url = await logoParaGuardar(archivo, LADO_DEL_LOGO);
      setLogoPropio(url);
      try {
        localStorage.setItem(claveDelLogo(negocio.id), url);
      } catch {
        // Sin espacio en el navegador: el logo se usa igual mientras esté abierta la pantalla.
      }
      aplicar((d) => asegurarLogo(d, { ...datos!, negocio: { ...datos!.negocio, tieneLogo: true } }));
      setAviso('Cambiamos el logo en tus diseños. El logo de tu negocio sigue igual en lo demás.');
    } catch {
      setError('No pudimos leer esa imagen. Prueba con otro archivo del logo.');
    }
  }

  function volverAlLogoDelNegocio() {
    setLogoPropio(null);
    try {
      localStorage.removeItem(claveDelLogo(negocio.id));
    } catch {
      // Nada que borrar.
    }
    setAviso(negocio.logoUrl ? 'Volvimos al logo de tu negocio.' : 'Quitamos el logo que subiste.');
  }
  const marcoSeleccion = capa && capa.tipo !== 'fondo' ? cajasVisibles[capa.id] : null;

  /** Quita la capa elegida (nunca el fondo). Se puede deshacer. */
  function eliminarSeleccion() {
    if (!capa || capa.tipo === 'fondo') return;
    const id = capa.id;
    arrastre.current = null;
    aplicar((d) => quitarCapa(d, id));
    setSeleccion(null);
  }

  eliminarConTecla.current = eliminarSeleccion;

  return (
    <section ref={contenedor} aria-label={etiqueta} className="space-y-4 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">{titulo ?? 'Diseña un flyer'}</h3>
        <p className="text-sm text-stone-600">
          Tu producto con los colores, el logo, las fuentes y los datos de tu negocio. Toca cualquier parte para cambiarla{uso === 'flyer' ? ' o usa la varita para ver otros diseños' : ''}.
        </p>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-semibold" id={idDelUso}>Para usar en</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby={idDelUso}>
          {USOS.map((u) => (
            <button key={u} type="button" role="radio" aria-checked={uso === u} onClick={() => elegirUso(u)}
              className={`rounded-xl px-2 py-2 text-left ring-1 transition ${uso === u ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white ring-stone-300 hover:bg-stone-100'}`}>
              <span className="block text-sm font-semibold">{NOMBRE_DE_USO[u]}</span>
              <span className={`block text-xs leading-snug ${uso === u ? 'text-stone-200' : 'text-stone-500'}`}>{DETALLE_DE_USO[u]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* La vista del flyer, arriba en el celular. */}
        <div className="space-y-3 lg:order-2">
          <BarraDeHistorial
            nombre={producto.nombre}
            puedeDeshacer={historial.length > 0}
            puedeRehacer={futuro.length > 0}
            alDeshacer={deshacer}
            alRehacer={rehacer}
            original={{ disponible: Boolean(diseno), alVolver: volverAlOriginal }}
          />
          <div className="flex flex-wrap items-center gap-2">
            {uso === 'flyer' && <Boton tamano="sm" onClick={abrirVarita} icono={<span aria-hidden="true">✦</span>}>Varita: sugerir diseños</Boton>}
            <Boton tamano="sm" variante="secundario" disabled={!diseno} onClick={() => {
              const nuevo = agregarTexto(diseno!, datos);
              aplicar(() => nuevo.diseno);
              setSeleccion(nuevo.id);
            }} icono={<span aria-hidden="true">T</span>}>Agregar texto</Boton>
          </div>
          {sugerencias && uso === 'flyer' && (
            <div className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200" role="group" aria-label="Diseños que sugiere la varita">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm">
                  <span className="font-semibold">Tu producto es {NOMBRE_DE_FORMA[sugerencias.forma]}.</span>{' '}
                  {sinFondo && recorteDisponible ? 'Estos diseños le quedan mejor:' : 'Estos diseños le quedan mejor. Si le quitas el fondo, la varita propone más.'}
                </p>
                <button type="button" aria-label="Cerrar sugerencias" onClick={() => setSugerencias(null)} className="rounded-md px-1.5 text-lg leading-none hover:bg-stone-200">×</button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {sugerencias.lista.map((s) => (
                  <MiniaturaDeSugerencia key={s.plantilla} sugerencia={s} recursos={recursos} alElegir={() => usarSugerencia(s)} />
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-center rounded-2xl bg-stone-100 p-3">
            <div className="relative w-full select-none" style={{ maxWidth: formato === 'historia' ? 320 : formato === 'ficha' ? 420 : 480, aspectRatio: `${W} / ${H}` }}>
              <canvas
                ref={lienzo}
                width={W}
                height={H}
                role="img"
                aria-label={`${uso === 'flyer' ? 'Flyer' : uso === 'perfil' ? 'Imagen de perfil' : 'Ficha del catálogo'} de ${producto.nombre}. Toca una parte para elegirla.`}
                className="h-full w-full cursor-pointer touch-none rounded-lg shadow-sm"
                onPointerDown={tocar}
                onPointerMove={arrastrar}
                onPointerUp={soltar}
                onPointerCancel={soltar}
              />
              {marcoSeleccion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute outline outline-2 outline-offset-2 outline-sky-500"
                  style={{ left: `${(marcoSeleccion.x / W) * 100}%`, top: `${(marcoSeleccion.y / H) * 100}%`, width: `${(marcoSeleccion.ancho / W) * 100}%`, height: `${(marcoSeleccion.alto / H) * 100}%` }}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Cambiar el tamaño"
                    className="pointer-events-auto absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-sky-500 shadow"
                    onPointerDown={tomarEsquina}
                    onPointerMove={arrastrar}
                    onPointerUp={soltar}
                    onPointerCancel={soltar}
                  />
                </div>
              )}
              {marcoSeleccion && capa && (
                // La papelera flota sobre la capa elegida, o debajo si la capa está muy arriba.
                <button
                  type="button"
                  aria-label={`Eliminar ${capa.nombre}`}
                  title="Eliminar (Suprimir)"
                  aria-keyshortcuts="Delete Backspace"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={eliminarSeleccion}
                  className="absolute z-10 inline-flex h-11 w-11 -translate-x-full items-center justify-center rounded-full bg-white text-red-700 shadow-md ring-1 ring-black/10 hover:bg-red-50 sm:h-9 sm:w-9"
                  style={{
                    left: `${((marcoSeleccion.x + marcoSeleccion.ancho) / W) * 100}%`,
                    top: marcoSeleccion.y > H * 0.12
                      ? `calc(${(marcoSeleccion.y / H) * 100}% - 3.25rem)`
                      : `calc(${((marcoSeleccion.y + marcoSeleccion.alto) / H) * 100}% + 0.75rem)`,
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                  </svg>
                </button>
              )}
              {!diseno && <p className="absolute inset-0 flex items-center justify-center text-sm text-stone-500">Armando tu flyer…</p>}
            </div>
          </div>
          <Boton
            className="w-full"
            disabled={!diseno || ocupado !== null}
            cargando={ocupado === clave}
            onClick={() => {
              if (!diseno) return;
              alDescargar(producto, formato, () => exportarFlyer(diseno, recursos), uso);
              const maqueta = alGuardarMaqueta && recetaDesdeDiseno(diseno);
              if (maqueta) alGuardarMaqueta!(maqueta);
            }}
          >
            {ocupado === clave ? 'Armando…' : `Descargar ${QUE_SE_DESCARGA[uso]} (${MEDIDA_DE_FLYER[formato].nombre.toLowerCase()}, JPG)`}
          </Boton>
        </div>

        <div className="space-y-4 lg:order-1">
          <div className={`grid gap-3 ${productoElegido === undefined ? 'sm:grid-cols-2' : ''}`}>
            {productoElegido === undefined && (
              <label className="etiqueta">Producto o servicio
                <select className="campo" value={producto.id} onChange={(e) => setProductoId(e.target.value)}>
                  {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </label>
            )}
            <label className="etiqueta">Medida
              <select className="campo" value={formato} onChange={(e) => aplicar((d) => cambiarFormato(d, e.target.value as FormatoDeFlyer))}>
                {FORMATOS_DE_FLYER.map((f) => <option key={f} value={f}>{MEDIDA_DE_FLYER[f].nombre} ({MEDIDA_DE_FLYER[f].detalle})</option>)}
              </select>
            </label>
          </div>

          <fieldset className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
            <legend className="sr-only">Imagen del producto</legend>
            <p aria-hidden="true" className="text-sm font-semibold">Imagen del producto</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="De dónde sale la imagen">
              {origenes.map((o) => (
                <button key={o} type="button" role="radio" aria-checked={origen === o}
                  disabled={o === 'subida' && !subida}
                  onClick={() => elegirOrigen(o)}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${origen === o ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white ring-stone-300 hover:bg-stone-100'} ${o === 'subida' && !subida ? 'hidden' : ''}`}>
                  {NOMBRE_DE_ORIGEN[o]}
                </button>
              ))}
              <label className="cursor-pointer rounded-full bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-stone-300 hover:bg-stone-100">
                Subir otra imagen
                <input type="file" accept="image/*" className="sr-only" onChange={subirImagen} />
              </label>
            </div>
            {origen === 'foto' && producto.ilustrativa && (
              <p className="text-xs text-stone-500">Esta foto es de la marca que lo fabrica: el flyer dice “Imagen ilustrativa”.</p>
            )}
            {!base ? (
              <p className="text-sm text-amber-800">Este producto no tiene foto. Sube una imagen para tu flyer.</p>
            ) : quitando ? (
              <div className="space-y-1">
                <p className="text-sm" aria-live="polite">{quitando.texto}</p>
                <BarraDeAvance valor={quitando.progreso} etiqueta={`Quitando el fondo de ${producto.nombre}`} />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {recorteDisponible ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={sinFondo} onChange={(e) => ponerSinFondo(e.target.checked)} />
                    Sin el fondo de la foto
                  </label>
                ) : (
                  <Boton tamano="sm" variante="secundario" onClick={() => void quitarFondo()} icono={<span aria-hidden="true">✂</span>}>Quitar fondo</Boton>
                )}
                <span className="text-xs text-stone-500">Se hace en tu navegador, sin costo.</span>
              </div>
            )}
          </fieldset>

          {<ReferenciasDeDiseno
            familia={familia}
            maquetas={maquetas}
            internet={internet}
            puedeBuscar={Boolean(alPedirInspiracion)}
            alBuscar={() => void buscarEnInternet()}
            formato={formato}
            datos={datos}
            conFondo={!(sinFondo && recorteDisponible)}
            escena={origen === 'escena'}
            recursos={recursos}
            puedeSubir={Boolean(alLeerReferencia)}
            leyendo={leyendo}
            referenciaSubida={referenciaSubida}
            alElegir={(receta, nombre) => usarReceta(receta, `Usaste ${nombre}, con tu marca y tus datos. Toca cualquier parte del diseño para cambiarla.`, false)}
            alSubir={(e) => void subirReferencia(e)}
          />}

          <ListaDeCapas
            diseno={diseno}
            seleccion={seleccion}
            alElegir={setSeleccion}
            alCambiar={(id, cambio) => aplicar((d) => cambiarCapa(d, id, cambio))}
          />

          {capa ? (
            <PanelDeCapa
              key={capa.id}
              capa={capa}
              marca={marca}
              formato={formato}
              logo={{ propio: Boolean(logoPropio), delNegocio: Boolean(negocio.logoUrl), alSubir: (e) => void subirLogo(e), alVolver: volverAlLogoDelNegocio }}
              alCambiar={cambiar}
              alEscalar={(factor) => aplicar((d) => escalarCapa(d, capa.id, factor))}
              alMover={(dx, dy) => aplicar((d) => moverCapa(d, capa.id, dx, dy))}
              alOrdenar={(dir) => aplicar((d) => reordenarCapa(d, capa.id, dir))}
              alQuitar={() => { aplicar((d) => quitarCapa(d, capa.id)); setSeleccion(null); }}
              alCerrar={() => setSeleccion(null)}
            />
          ) : (
            <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600 ring-1 ring-stone-200">
              Toca una parte del diseño, o elígela en la lista de capas, para cambiar su texto, tamaño, color, fuente o el logo.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Boton tamano="sm" variante="fantasma" onClick={refrescarDatos}>Poner otra vez los datos del negocio</Boton>
          </div>
          {!negocio.contacto.direccion && (
            <p className="text-xs text-stone-500">¿Quieres tu dirección en el flyer? Agrégala en “Tus contactos en las piezas”.</p>
          )}
        </div>
      </div>
      {aviso && (
        <div role="status" className="flex items-start gap-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950 ring-1 ring-emerald-200">
          <p className="flex-1">{aviso}</p>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setAviso(null)} className="rounded-md px-1.5 text-lg leading-none hover:bg-emerald-100">×</button>
        </div>
      )}
      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
    </section>
  );
}

/** Una sugerencia de la varita, dibujada en chico para elegirla de un vistazo. */
function MiniaturaDeSugerencia({ sugerencia, recursos, alElegir }: { sugerencia: Pick<Sugerencia, 'diseno' | 'nombre' | 'motivo'>; recursos: RecursosDelFlyer; alElegir: () => void }) {
  const lienzo = useRef<HTMLCanvasElement | null>(null);
  const { ancho, alto } = MEDIDA_DE_FLYER[sugerencia.diseno.formato];
  useEffect(() => {
    const c = lienzo.current?.getContext('2d');
    if (!c) return;
    let vigente = true;
    void cargarFuentes(sugerencia.diseno).then(() => vigente && pintarFlyer(c, sugerencia.diseno, recursos));
    pintarFlyer(c, sugerencia.diseno, recursos);
    return () => { vigente = false; };
  }, [sugerencia, recursos]);
  return (
    <button type="button" onClick={alElegir} className="group space-y-1 rounded-lg p-1 text-left hover:bg-white focus-visible:bg-white" aria-label={`Usar el diseño ${sugerencia.nombre}: ${sugerencia.motivo}`}>
      <canvas ref={lienzo} width={ancho} height={alto} className="w-full rounded-md ring-1 ring-black/10 group-hover:ring-2 group-hover:ring-stone-900" style={{ aspectRatio: `${ancho} / ${alto}` }} />
      <span className="block text-xs font-semibold">{sugerencia.nombre}</span>
      <span className="block text-[0.7rem] leading-snug text-stone-500">{sugerencia.motivo}</span>
    </button>
  );
}

interface EstadoDeInternet {
  inspiraciones: InspiracionWeb[];
  /** Lo que cuesta buscar, en dólares (null: todavía no se sabe). */
  costo: number | null;
  restantes: number | null;
  buscando: boolean;
  error: string | null;
  guardadas: boolean;
}

const formatoDeDolares = (usd: number) => `US$ ${usd.toLocaleString('es-PE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;

/**
 * Sugerencias de diseño que llegan solas: las maquetas de otros negocios del
 * rubro, la estructura de los flyers mejor posicionados en internet y las
 * referencias propias de Crearticulo. De los otros negocios y de internet solo
 * se usa la estructura (dónde va cada cosa, el fondo, los adornos y el tipo de
 * letra): el diseño se arma con la marca y los datos de este negocio. Subir un
 * flyer propio queda como opción, al final.
 */
function ReferenciasDeDiseno({ familia, formato, datos, conFondo, escena, recursos, maquetas, internet, puedeBuscar, puedeSubir, leyendo, referenciaSubida, alElegir, alBuscar, alSubir }: {
  familia: ReturnType<typeof familiaDelRubro>;
  formato: FormatoDeFlyer;
  datos: DatosDelFlyer;
  conFondo: boolean;
  /** La imagen es una escena con IA: va sin marco. */
  escena: boolean;
  recursos: RecursosDelFlyer;
  maquetas: { receta: Receta; negocios: number }[];
  internet: EstadoDeInternet;
  puedeBuscar: boolean;
  puedeSubir: boolean;
  leyendo: boolean;
  referenciaSubida: string | null;
  alElegir: (receta: Receta, nombre: string) => void;
  alBuscar: () => void;
  alSubir: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  const vista = useCallback((receta: Receta, nombre: string, motivo: string) => {
    const { diseno } = disenoDesdeReceta(receta, formato, datos, { conFondo });
    return { nombre, motivo, diseno: escena ? conEscena(diseno) : diseno };
  }, [formato, datos, conFondo, escena]);
  const propias = useMemo(() => referenciasDelRubro(familia).map((r) => ({ id: r.id, receta: r.receta, alUsar: `la referencia ${r.nombre}`, vista: vista(r.receta, r.nombre, r.detalle) })), [familia, vista]);
  const delRubro = useMemo(() => maquetas.slice(0, 4).map((m, i) => ({
    id: `rubro-${i}`, receta: m.receta, alUsar: 'una maqueta de tu rubro',
    vista: vista(m.receta, `Del rubro ${i + 1}`, `Usada por ${m.negocios} negocios de ${NOMBRE_DE_FAMILIA[familia] === 'tu negocio' ? 'tu rubro' : NOMBRE_DE_FAMILIA[familia]}.`),
  })), [maquetas, vista, familia]);
  const deInternet = useMemo(() => internet.inspiraciones.slice(0, 4).map((x) => ({
    id: `web-${x.posicion}-${x.dominio}`, receta: x.receta, alUsar: `la estructura de un flyer de ${x.dominio}`,
    vista: vista(x.receta, `Puesto ${x.posicion} en internet`, `Estructura de un flyer de ${x.dominio}.`),
  })), [internet.inspiraciones, vista]);
  const grilla = (lista: { id: string; receta: Receta; alUsar: string; vista: ReturnType<typeof vista> }[], etiqueta: string) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={etiqueta}>
      {lista.map((x) => <MiniaturaDeSugerencia key={x.id} sugerencia={x.vista} recursos={recursos} alElegir={() => alElegir(x.receta, x.alUsar)} />)}
    </div>
  );
  return (
    <fieldset className="space-y-4 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <legend className="sr-only">Referencias de diseño</legend>
      <div>
        <p className="text-sm font-semibold">Sugerencias para {NOMBRE_DE_FAMILIA[familia]}</p>
        <p className="text-xs text-stone-500">Ya vienen armadas con tu marca y tus datos. De otros negocios y de internet tomamos solo la estructura, nunca sus fotos, textos ni logos.</p>
      </div>

      {delRubro.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Las que más usan los negocios de tu rubro</p>
          {grilla(delRubro, 'Maquetas de negocios de tu rubro')}
        </div>
      )}

      {puedeBuscar && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Mejor posicionados en internet</p>
          {deInternet.length > 0 ? (
            <>
              {grilla(deInternet, 'Estructuras de flyers de internet')}
              <p className="text-xs text-stone-500">Leímos solo cómo están armados los primeros resultados de la búsqueda. No guardamos sus imágenes.</p>
            </>
          ) : internet.buscando ? (
            <p className="text-sm" aria-live="polite">Buscando los flyers mejor posicionados de tu rubro y leyendo cómo están armados…</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Boton tamano="sm" variante="secundario" disabled={internet.restantes === 0} onClick={alBuscar} icono={<span aria-hidden="true">⌕</span>}>
                Buscar en internet{internet.costo != null ? ` · ${internet.costo > 0 ? formatoDeDolares(internet.costo) : 'sin costo'}` : ''}
              </Boton>
              <span className="text-xs text-stone-500">
                {internet.restantes === 0
                  ? 'Ya buscaste 3 veces hoy.'
                  : `Una búsqueda${internet.costo ? ` cuesta ${formatoDeDolares(internet.costo)}` : ''}; leer los flyers es gratis. Queda guardada para tu rubro.`}
              </span>
            </div>
          )}
          {internet.error && <p role="alert" className="text-sm text-amber-800">{internet.error}</p>}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Diseños de Crearticulo para tu rubro</p>
        {grilla(propias, 'Referencias de tu rubro')}
      </div>

      {puedeSubir && (
        <details className="rounded-lg border-t border-stone-200 pt-3" open={Boolean(referenciaSubida) || leyendo}>
          <summary className="cursor-pointer text-sm font-medium text-stone-700">¿Tienes un flyer que te guste? Súbelo (opcional)</summary>
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              {referenciaSubida && (
                <img src={referenciaSubida} alt="Tu imagen de referencia" className="h-16 w-16 rounded-md object-cover ring-1 ring-black/10" />
              )}
              {leyendo ? (
                <p className="text-sm" aria-live="polite">Leyendo el estilo de tu referencia…</p>
              ) : (
                <label className="cursor-pointer rounded-full bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-stone-300 hover:bg-stone-100">
                  {referenciaSubida ? 'Subir otra referencia' : 'Subir una imagen de referencia'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Imagen de referencia" onChange={alSubir} />
                </label>
              )}
            </div>
            <p className="text-xs text-stone-500">
              Tomamos su composición, su fondo y sus adornos, y lo armamos con tus colores, tu logo y tus datos. No copiamos sus textos, logos ni fotos. Sin costo.
            </p>
          </div>
        </details>
      )}
    </fieldset>
  );
}

/** Achica una imagen en el navegador a un JPG liviano, para mandarla al modelo. */
async function achicarImagen(archivo: File, ladoMaximo: number): Promise<ImagenDeReferencia> {
  const imagen = await createImageBitmap(archivo).catch(() => {
    throw new Error('No pudimos abrir esa imagen. Prueba con un JPG o PNG.');
  });
  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(imagen.width * escala));
  lienzo.height = Math.max(1, Math.round(imagen.height * escala));
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no pudo preparar la imagen.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  const url = lienzo.toDataURL('image/jpeg', 0.85);
  return { mime: 'image/jpeg', base64: url.slice(url.indexOf(',') + 1) };
}

/** El logo achicado como PNG (conserva la transparencia), para guardarlo en el navegador. */
async function logoParaGuardar(archivo: File, ladoMaximo: number): Promise<string> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(imagen.width * escala));
  lienzo.height = Math.max(1, Math.round(imagen.height * escala));
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no pudo preparar la imagen.');
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return lienzo.toDataURL('image/png');
}

const ICONO_DE_CAPA: Record<Capa['tipo'], string> = { fondo: '▧', forma: '◯', producto: '▣', logo: '◉', texto: 'T', redes: '@' };

function ListaDeCapas({ diseno, seleccion, alElegir, alCambiar }: {
  diseno: DisenoDeFlyer | null;
  seleccion: string | null;
  alElegir: (id: string) => void;
  alCambiar: (id: string, cambio: Partial<Capa>) => void;
}) {
  if (!diseno) return null;
  // De arriba hacia abajo, como se ven: la última capa pintada va primero.
  const capas = [...diseno.capas].reverse();
  return (
    <details className="rounded-xl ring-1 ring-stone-200" open>
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Capas ({capas.length})</summary>
      <ul className="max-h-56 space-y-0.5 overflow-y-auto px-2 pb-2" aria-label="Capas del flyer">
        {capas.map((c) => (
          <li key={c.id} className={`flex items-center gap-2 rounded-lg px-1.5 py-1 ${c.id === seleccion ? 'bg-sky-50 ring-1 ring-sky-300' : ''}`}>
            <span aria-hidden="true" className="w-5 text-center text-stone-500">{ICONO_DE_CAPA[c.tipo]}</span>
            <button type="button" onClick={() => alElegir(c.id)} aria-pressed={c.id === seleccion}
              className={`min-w-0 flex-1 truncate text-left text-sm ${c.visible ? '' : 'text-stone-400 line-through'}`}>
              {c.tipo === 'texto' && c.rol === 'libre' ? `Texto: ${c.texto.slice(0, 24)}` : c.nombre}
            </button>
            <button type="button" onClick={() => alCambiar(c.id, { visible: !c.visible })} aria-label={`${c.visible ? 'Ocultar' : 'Mostrar'} ${c.nombre}`}
              className="rounded px-1.5 py-0.5 text-xs text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100">
              {c.visible ? 'Ocultar' : 'Mostrar'}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Fila({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{etiqueta}</p>
      {children}
    </div>
  );
}

/** Los colores de la marca como muestras, y un selector para cualquier otro. */
function Colores({ etiqueta, valor, marca, alElegir, conNinguno }: {
  etiqueta: string;
  valor: string | null;
  marca: Pick<PropuestaMarca, 'paleta'>;
  alElegir: (hex: string | null) => void;
  conNinguno?: boolean;
}) {
  const opciones = coloresParaElegir(marca);
  const actual = valor?.toUpperCase() ?? null;
  return (
    <Fila etiqueta={etiqueta}>
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={etiqueta}>
        {conNinguno && (
          <button type="button" role="radio" aria-checked={actual === null} aria-label="Sin color" onClick={() => alElegir(null)}
            className={`h-8 w-8 rounded-full bg-white text-xs text-stone-500 ring-1 ring-stone-300 ${actual === null ? 'outline outline-2 outline-offset-2 outline-stone-900' : ''}`}>
            ∅
          </button>
        )}
        {opciones.map((c) => (
          <button key={c.hex} type="button" role="radio" aria-checked={actual === c.hex} aria-label={c.nombre} title={c.nombre} onClick={() => alElegir(c.hex)}
            className={`h-8 w-8 rounded-full ring-1 ring-black/15 ${actual === c.hex ? 'outline outline-2 outline-offset-2 outline-stone-900' : ''}`}
            style={{ background: c.hex }} />
        ))}
        <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/15" title="Otro color"
          style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}>
          <span className="sr-only">Otro color para {etiqueta.toLowerCase()}</span>
          <input type="color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={actual && /^#[0-9A-F]{6}$/.test(actual) ? actual : '#000000'}
            onChange={(e) => alElegir(e.target.value.toUpperCase())} />
        </label>
      </div>
    </Fila>
  );
}

const PESOS = [[400, 'Normal'], [600, 'Semi negrita'], [700, 'Negrita'], [800, 'Extra negrita']] as const;

function PanelDeCapa({ capa, marca, formato, logo, alCambiar, alEscalar, alMover, alOrdenar, alQuitar, alCerrar }: {
  capa: Capa;
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  formato: FormatoDeFlyer;
  /** Para cambiar el logo de los diseños por otro, o volver al del negocio. */
  logo: { propio: boolean; delNegocio: boolean; alSubir: (e: ChangeEvent<HTMLInputElement>) => void; alVolver: () => void };
  alCambiar: (cambio: Partial<Capa>) => void;
  alEscalar: (factor: number) => void;
  alMover: (dx: number, dy: number) => void;
  alOrdenar: (direccion: 1 | -1) => void;
  alQuitar: () => void;
  alCerrar: () => void;
}) {
  const fuentes = fuentesParaElegir(marca);
  const { ancho: W } = MEDIDA_DE_FLYER[formato];
  return (
    <div className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200" role="group" aria-label={`Cambiar ${capa.nombre}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{capa.nombre}</p>
        <button type="button" onClick={alCerrar} aria-label="Cerrar" className="rounded-md px-1.5 text-lg leading-none hover:bg-stone-200">×</button>
      </div>

      {capa.tipo === 'texto' && (
        <>
          <label className="etiqueta">Texto
            <textarea aria-label="Texto" className="campo min-h-[4.5rem]" value={capa.texto} rows={capa.rol === 'detalles' ? 4 : 2} onChange={(e) => alCambiar({ texto: e.target.value })} />
          </label>
          <Deslizador etiqueta="Tamaño de letra" min={TAMANO_MINIMO_DE_TEXTO} max={TAMANO_MAXIMO_DE_TEXTO} valor={capa.tamano} sufijo="px" alCambiar={(v) => alCambiar({ tamano: v })} />
          <Deslizador etiqueta="Ancho de la caja" min={80} max={W} valor={capa.ancho} sufijo="px" alCambiar={(v) => alCambiar({ ancho: v })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="etiqueta">Fuente
              <select className="campo" value={capa.fuente} onChange={(e) => alCambiar({ fuente: e.target.value })} style={{ fontFamily: `"${capa.fuente}", system-ui` }}>
                <optgroup label="Fuentes de tu marca">
                  {fuentes.deLaMarca.map((f) => <option key={f} value={f}>{f}{f === marca.tipografias.titulos ? ' (títulos)' : ' (textos)'}</option>)}
                </optgroup>
                <optgroup label="Otras fuentes">
                  {fuentes.otras.map((f) => <option key={f} value={f}>{f}</option>)}
                </optgroup>
              </select>
            </label>
            <label className="etiqueta">Grosor
              <select className="campo" value={capa.peso} onChange={(e) => alCambiar({ peso: Number(e.target.value) as 400 | 600 | 700 | 800 })}>
                {PESOS.map(([peso, nombre]) => <option key={peso} value={peso}>{nombre}</option>)}
              </select>
            </label>
          </div>
          {!fuentes.deLaMarca.includes(capa.fuente) && (
            <p className="text-xs text-amber-800">Esta fuente no es de tu marca. Para mantener tu estilo, usa {fuentes.deLaMarca.join(' o ')}.</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex overflow-hidden rounded-lg ring-1 ring-stone-300" role="radiogroup" aria-label="Alineación">
              {([['left', 'Izquierda', '⇤'], ['center', 'Centro', '↔'], ['right', 'Derecha', '⇥']] as const).map(([valor, nombre, icono]) => (
                <button key={valor} type="button" role="radio" aria-checked={capa.alinear === valor} aria-label={nombre} onClick={() => alCambiar({ alinear: valor })}
                  className={`h-9 w-10 text-sm ${capa.alinear === valor ? 'bg-stone-900 text-white' : 'bg-white hover:bg-stone-100'}`}>
                  <span aria-hidden="true">{icono}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={capa.mayusculas} onChange={(e) => alCambiar({ mayusculas: e.target.checked })} />
              Mayúsculas
            </label>
          </div>
          <Colores etiqueta="Color del texto" valor={capa.color} marca={marca} alElegir={(hex) => hex && alCambiar({ color: hex })} />
          <Colores etiqueta="Pastilla detrás" valor={capa.pastilla} marca={marca} conNinguno alElegir={(hex) => alCambiar({ pastilla: hex })} />
        </>
      )}

      {capa.tipo === 'producto' && (
        <>
          <Deslizador etiqueta="Tamaño" min={150} max={Math.round(W * 1.4)} valor={capa.ancho} sufijo="px" alCambiar={(v) => alEscalar(v / capa.ancho)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={capa.sombra} onChange={(e) => alCambiar({ sombra: e.target.checked })} />
            Sombra debajo
          </label>
          <Colores etiqueta="Marco de foto" valor={capa.marco} marca={marca} conNinguno alElegir={(hex) => alCambiar({ marco: hex })} />
        </>
      )}

      {capa.tipo === 'logo' && (
        <>
          <Deslizador etiqueta="Tamaño" min={40} max={Math.round(W * 0.6)} valor={capa.lado} sufijo="px" alCambiar={(v) => alCambiar({ lado: v })} />
          <div className="inline-flex overflow-hidden rounded-lg ring-1 ring-stone-300" role="radiogroup" aria-label="Forma del logo">
            {([['circulo', 'En un círculo'], ['libre', 'Tal cual']] as const).map(([valor, nombre]) => (
              <button key={valor} type="button" role="radio" aria-checked={capa.forma === valor} onClick={() => alCambiar({ forma: valor })}
                className={`px-3 py-1.5 text-sm ${capa.forma === valor ? 'bg-stone-900 text-white' : 'bg-white hover:bg-stone-100'}`}>{nombre}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-full bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-stone-300 hover:bg-stone-100">
              Cambiar el logo
              <input type="file" accept="image/*" aria-label="Subir otro logo" className="sr-only" onChange={logo.alSubir} />
            </label>
            {logo.propio && (
              <Boton tamano="sm" variante="fantasma" onClick={logo.alVolver}>{logo.delNegocio ? 'Volver al logo del negocio' : 'Quitar el logo que subí'}</Boton>
            )}
          </div>
          <p className="text-xs text-stone-500">El logo que subas aquí se usa solo en tus diseños, no cambia el de tu negocio.</p>
        </>
      )}

      {capa.tipo === 'forma' && (
        <>
          <Deslizador etiqueta="Tamaño" min={30} max={Math.round(W * 1.5)} valor={capa.ancho} sufijo="px" alCambiar={(v) => alEscalar(v / capa.ancho)} />
          <Deslizador etiqueta="Opacidad" min={5} max={100} valor={Math.round(capa.opacidad * 100)} sufijo="%" alCambiar={(v) => alCambiar({ opacidad: v / 100 })} />
          <Colores etiqueta="Color" valor={capa.color} marca={marca} alElegir={(hex) => hex && alCambiar({ color: hex })} />
        </>
      )}

      {capa.tipo === 'redes' && (
        <>
          <Deslizador etiqueta="Tamaño" min={20} max={160} valor={capa.tamano} sufijo="px" alCambiar={(v) => alCambiar({ tamano: v })} />
          <Colores etiqueta="Color de los círculos" valor={capa.color} marca={marca} alElegir={(hex) => hex && alCambiar({ color: hex })} />
          <Colores etiqueta="Color de las letras" valor={capa.tinta} marca={marca} alElegir={(hex) => hex && alCambiar({ tinta: hex })} />
        </>
      )}

      {capa.tipo === 'fondo' && (
        <>
          <label className="etiqueta">Estilo
            <select className="campo" value={capa.estilo} onChange={(e) => alCambiar({ estilo: e.target.value as typeof capa.estilo, velo: e.target.value === 'foto' ? Math.max(capa.velo, 0.2) : capa.velo })}>
              <option value="solido">Un color</option>
              <option value="degradado">Degradado</option>
              <option value="radial">Luz al centro</option>
              <option value="foto">La imagen de fondo</option>
              <option value="marca">Fondo de marca</option>
            </select>
          </label>
          {capa.estilo === 'marca' && (
            <div role="radiogroup" aria-label="Fondo de marca" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {FONDOS_DE_RECORTE.map((opcion) => {
                const elegido = (capa.fondoDeMarca ?? 'formas') === opcion;
                return (
                  <button key={opcion} type="button" role="radio" aria-checked={elegido} onClick={() => alCambiar({ fondoDeMarca: opcion })}
                    className={`flex flex-col items-center gap-1 rounded-lg p-1 text-[0.7rem] font-medium ${elegido ? 'bg-white text-stone-900 shadow ring-2 ring-stone-900' : 'text-stone-600 hover:bg-white'}`}>
                    <span aria-hidden="true" className="block aspect-square w-full rounded-md ring-1 ring-black/10" style={{ background: disenoDeRecorte(opcion, marca).css }} />
                    {NOMBRE_DE_FONDO[opcion]}
                  </button>
                );
              })}
            </div>
          )}
          {capa.estilo !== 'marca' && <Colores etiqueta={capa.estilo === 'foto' ? 'Color encima de la imagen' : 'Primer color'} valor={capa.colores[0]} marca={marca} alElegir={(hex) => hex && alCambiar({ colores: [hex, capa.colores[1]] })} />}
          {(capa.estilo === 'degradado' || capa.estilo === 'radial') && (
            <Colores etiqueta="Segundo color" valor={capa.colores[1]} marca={marca} alElegir={(hex) => hex && alCambiar({ colores: [capa.colores[0], hex] })} />
          )}
          {capa.estilo === 'foto' && (
            <Deslizador etiqueta="Cuánto color encima" min={0} max={90} valor={Math.round(capa.velo * 100)} sufijo="%" alCambiar={(v) => alCambiar({ velo: v / 100 })} />
          )}
        </>
      )}

      {capa.tipo !== 'fondo' && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-200 pt-3">
          <span className="mr-1 text-sm">Mover</span>
          {([['Mover a la izquierda', '←', -PASO, 0], ['Mover a la derecha', '→', PASO, 0], ['Mover arriba', '↑', 0, -PASO], ['Mover abajo', '↓', 0, PASO]] as const).map(([nombre, flecha, dx, dy]) => (
            <button key={nombre} type="button" aria-label={nombre} onClick={() => alMover(dx, dy)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white text-base ring-1 ring-stone-300 hover:ring-stone-500">
              <span aria-hidden="true">{flecha}</span>
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-stone-300" aria-hidden="true" />
          <Boton tamano="sm" variante="secundario" onClick={() => alOrdenar(1)}>Traer al frente</Boton>
          <Boton tamano="sm" variante="secundario" onClick={() => alOrdenar(-1)}>Enviar atrás</Boton>
          <Boton tamano="sm" variante="peligro" onClick={alQuitar}>Quitar</Boton>
        </div>
      )}
    </div>
  );
}

function Deslizador({ etiqueta, min, max, valor, sufijo, alCambiar }: { etiqueta: string; min: number; max: number; valor: number; sufijo: string; alCambiar: (v: number) => void }) {
  const actual = Math.round(Math.min(max, Math.max(min, valor)));
  return (
    <label className="flex items-center gap-3 text-sm">
      <span className="w-28 shrink-0">{etiqueta}</span>
      <input type="range" className="min-w-0 flex-1" min={min} max={max} value={actual} aria-valuetext={`${actual} ${sufijo}`} onChange={(e) => alCambiar(Number(e.target.value))} />
      <span className="w-16 shrink-0 text-right tabular-nums text-stone-600" aria-hidden="true">{actual} {sufijo}</span>
    </label>
  );
}
