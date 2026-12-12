import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  buscarProducto,
  DEFINICIONES_DE_ESTILO,
  estilosParaElegir,
  fichasVigentes,
  guiaDelRubro,
  NIVEL_POR_DEFECTO,
  puedeAgregarProductos,
  resumirEquipo,
  validarFoto,
  type AccionDelJefe,
  type Ayudante,
  type ContextoDelCambio,
  type FotoParaNuevo,
  type Marca,
  paletasParaElegir,
} from '@crearticulo/agents';
import { guardarConversacion, leerConversacion, mensaje, type GuiaDeCatalia, type Interactivo, type MensajeDeConversacion, type Tarjeta } from '../conversacion.ts';
import { RedesEnLaConversacion } from './RedesEnLaConversacion.tsx';
import { EleccionDeDiseno, disenoElegido } from './EleccionDeDiseno.tsx';
import { COLORES_NEUTROS, coloresDeMarca, MiniaturaDeDiseno } from './MiniaturaDeDiseno.tsx';
import { pedirVistaDelCatalogo } from './VistaDelCatalogo.tsx';
import { useEntregas } from '../useEntregas.ts';
import type { EtiquetaDeProducto, NegocioGuardado, ProductoGuardado, ProductoNuevo, ResultadoDelLote, Servicio, Situacion } from '../servicio/tipos.ts';
import { Burbuja, Escribiendo } from './Burbujas.tsx';
import { TarjetaDeLote, TarjetaDeEstilo, type FotoParaEstilo } from './LoteEnLaConversacion.tsx';
import { costoDelEstilo, filaDeLote, fotos as cuantasFotos, motivoSinEstilo, productoDeFila, revisarFotosDelLote, seccionDeFila, seccionesNuevas, FOTOS_POR_LOTE, type FilaDeLote } from '../loteDeFotos.ts';
import { Boton } from './ui.tsx';

/** Quién del equipo hace cada acción del Jefe, para contarlo en la conversación. */
const QUIEN_HACE: Record<Exclude<AccionDelJefe['tipo'], 'responder'>, string> = {
  agregar_producto: 'Escribe tus fichas',
  cambiar_precio: 'Arma tu catálogo',
  poner_insignia: 'Arma tu catálogo',
  quitar_producto: 'Arma tu catálogo',
  volver_a_agregar: 'Arma tu catálogo',
  renombrar: 'Escribe tus fichas',
  mover_de_seccion: 'Ordena tus productos',
  nueva_imagen: 'Prepara tus imágenes',
};

/** Lo que cada ayudante decidió, con los datos reales de su trabajo. */
function decisionDe(id: Ayudante, situacion: Situacion): string {
  switch (id) {
    case 'marca': {
      const marca = situacion.marcas.find((m) => m.estado === 'aprobada')
        ?? [...situacion.marcas].sort((a, b) => b.version - a.version)[0];
      if (!marca) return '';
      const colores = marca.paleta.slice(0, 3).map((c) => c.nombre.toLowerCase()).join(', ');
      return `Elegí un estilo ${marca.estilo.toLowerCase()}, con ${colores} y letras ${marca.tipografias.titulos}.`;
    }
    case 'productos': {
      const secciones = situacion.catalogo.categorias.filter((c) => c.padre_id === null).map((c) => c.nombre);
      return secciones.length > 0 ? `Ordené tus productos en ${secciones.length} ${secciones.length === 1 ? 'sección' : 'secciones'}: ${secciones.slice(0, 5).join(', ')}.` : '';
    }
    case 'fichas': {
      const n = fichasVigentes(situacion.catalogo.fichas).length;
      return n > 0 ? `Escribí ${n} ${n === 1 ? 'ficha' : 'fichas'} en el tono de tu marca.` : '';
    }
    case 'imagenes': {
      const n = situacion.piezas.length;
      return n > 0 ? `Preparé ${n} ${n === 1 ? 'imagen' : 'imágenes'} con tus colores y tu logo.` : '';
    }
    case 'catalogo':
      return situacion.pies ? 'Escribí los textos para tus redes y armé tu catálogo.' : '';
  }
}

const ANCHO = '(min-width: 1024px)';
const esAncho = () => typeof window !== 'undefined' && (window.matchMedia?.(ANCHO).matches ?? false);

/** Si la pantalla es ancha (escritorio): ahí la conversación es un panel al costado; en el celular, una hoja desde abajo. */
function useEsAncho() {
  const [ancho, setAncho] = useState(esAncho);
  useEffect(() => {
    const consulta = window.matchMedia?.(ANCHO);
    if (!consulta) return;
    const alCambiar = () => setAncho(consulta.matches);
    consulta.addEventListener?.('change', alCambiar);
    return () => consulta.removeEventListener?.('change', alCambiar);
  }, []);
  return ancho;
}

function irA(destino: NonNullable<Tarjeta['destino']>, alIr: (seccion: 'marca' | 'catalogo' | 'imagenes' | 'descargas') => void) {
  const suave = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const terminado = document.getElementById('catalogo-terminado');
  if (destino === 'catalogo' && terminado) return terminado.scrollIntoView({ behavior: suave, block: 'start' });
  if (destino === 'descargas' && terminado?.nextElementSibling) return terminado.nextElementSibling.scrollIntoView({ behavior: suave, block: 'start' });
  alIr(destino);
}

/**
 * La conversación con el Jefe de equipo, en una ventana flotante que se abre
 * desde un botón en la esquina, en cualquier pantalla del panel. Cuenta lo que
 * cada agente decide y le pasa al siguiente, entrega los resultados como
 * tarjetas y recibe pedidos de cambio en palabras, que el Jefe reparte al
 * agente que toca. Las pantallas del panel siguen detrás, para ver y ajustar a mano.
 */
/** "A, B y C". */
function enumerar(nombres: string[]): string {
  return nombres.length <= 1 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

export function ConversacionDelEquipo({ servicio, negocio, situacion, alAgregarProductos, alEditarEtiqueta, alCambiarEstado, alIr, guia = null, alCambiarGuia, alProbarPaleta, alEditarFicha = null }: {
  servicio: Servicio;
  negocio: NegocioGuardado;
  situacion: Situacion;
  /** Agrega varios productos a la vez (los que llegaron juntos a la conversación). */
  alAgregarProductos: (nuevos: ProductoNuevo[]) => Promise<ResultadoDelLote[]>;
  alEditarEtiqueta: (productoId: string, etiqueta: EtiquetaDeProducto) => Promise<void>;
  alCambiarEstado: (productoId: string, estado: 'activo' | 'retirado') => Promise<void>;
  alIr: (seccion: 'marca' | 'catalogo' | 'imagenes' | 'descargas') => void;
  /** Los pasos con la persona, si el negocio nació de la conversación. */
  guia?: GuiaDeCatalia | null;
  alCambiarGuia?: (guia: GuiaDeCatalia) => void;
  /** Muestra una paleta en todo el panel mientras la persona la prueba (null: vuelve a la de su marca). */
  alProbarPaleta?: (paleta: Marca['paleta'] | null) => void;
  /** Abre el editor de Imágenes en "Ficha del catálogo" de un producto (null: todavía no hay imágenes). */
  alEditarFicha?: ((productoId: string) => void) | null;
}) {
  const [mensajes, setMensajes] = useState<MensajeDeConversacion[]>(() => {
    const guardados = leerConversacion(negocio.id);
    return guardados.length > 0 ? guardados : [mensaje('jefe', `Tu equipo trabaja en ${negocio.nombre}. Si quieres cambiar algo, escríbemelo aquí: "sube los precios", "agrega un producto", "pon Oferta en…".`)];
  });
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState<string | null>(null);
  const ancho = useEsAncho();
  // Si el negocio nació de la frase al Jefe y el equipo aún trabaja, en una pantalla ancha la conversación empieza abierta para ver qué decide cada uno.
  // Si Catalia espera que la persona elija algo, empieza abierta también en el celular.
  const [abierta, setAbierta] = useState(() => Boolean(guia && (guia.fotos === 'pendiente' || guia.paleta === 'pendiente')) || (esAncho()
    && mensajes.some((m) => m.tarjeta?.tipo === 'entendido')
    && !resumirEquipo(situacion.ejecucion, situacion.pasos, { automatico: true }).terminado));
  const [vistos, setVistos] = useState(() => mensajes.length);
  const [asomo, setAsomo] = useState<string | null>(null);
  const [asomoCerrado, setAsomoCerrado] = useState<string | null>(null);
  const ventana = useRef<HTMLElement>(null);
  const botonFlotante = useRef<HTMLButtonElement>(null);
  const abiertaPorPersona = useRef(false);
  // Las imágenes con IA que se pidieron por la conversación y esperan ponerse en el catálogo.
  const esperandoEscenas = useRef(new Map<string, number>());
  const lista = useRef<HTMLUListElement>(null);

  const agregar = (...nuevos: MensajeDeConversacion[]) => setMensajes((antes) => {
    const ids = new Set(antes.map((m) => m.id));
    return [...antes, ...nuevos.filter((m) => !ids.has(m.id))];
  });
  useEffect(() => guardarConversacion(negocio.id, mensajes), [negocio.id, mensajes]);
  // En el escritorio, la conversación abierta va al costado y el panel se corre para que no tape "Tu equipo" ni el catálogo.
  useEffect(() => {
    document.body.classList.toggle('con-catalia-al-costado', abierta && ancho);
    return () => document.body.classList.remove('con-catalia-al-costado');
  }, [abierta, ancho]);

  const actualizar = (id: string, cambio: (i: Interactivo) => Interactivo, texto?: string) => setMensajes((antes) => antes.map((m) => (
    m.id === id && m.interactivo ? { ...m, interactivo: cambio(m.interactivo), ...(texto ? { texto } : {}) } : m
  )));
  const [ocupado, setOcupado] = useState<string | null>(null);

  // --- Paso 1 de Catalia: una foto para cada producto que llegó sin foto. ---
  const buscandoFotos = useRef(new Set<string>());
  const eligeCatalia = useRef(false);
  async function elegirFoto(id: string, productoId: string, foto: FotoParaNuevo, indice: number) {
    actualizar(id, (i) => ({ ...i, elegida: indice } as Interactivo));
    try {
      await servicio.elegirFotoDeInternet(negocio.id, productoId, foto);
    } catch (e) {
      actualizar(id, (i) => ({ ...i, elegida: undefined } as Interactivo));
      agregar(mensaje('jefe', `No pude guardar esa foto: ${(e as Error).message} Prueba con otra o sube la tuya.`));
    }
  }
  async function subirFotoPropia(id: string, productoId: string, archivo: File) {
    const problema = validarFoto(archivo);
    if (problema) return agregar(mensaje('jefe', problema));
    actualizar(id, (i) => ({ ...i, elegida: 'propia' } as Interactivo));
    try {
      await servicio.subirFotoDeProducto(negocio.id, productoId, archivo);
    } catch (e) {
      actualizar(id, (i) => ({ ...i, elegida: undefined } as Interactivo));
      agregar(mensaje('jefe', `No pude subir tu foto: ${(e as Error).message}`));
    }
  }
  /** "Foto" junto a un producto ya creado: la persona sube la suya y queda en el catálogo. */
  const [subiendoFoto, setSubiendoFoto] = useState<string | null>(null);
  async function ponerFotoAProducto(productoId: string, nombre: string, archivo: File) {
    const problema = validarFoto(archivo);
    if (problema) return agregar(mensaje('jefe', problema));
    setSubiendoFoto(productoId);
    try {
      await servicio.subirFotoDeProducto(negocio.id, productoId, archivo);
      agregar(mensaje('jefe', `Listo, puse tu foto en ${nombre}. Ya sale en tu catálogo y en sus imágenes.`));
    } catch (e) {
      agregar(mensaje('jefe', `No pude subir tu foto: ${(e as Error).message}`));
    } finally {
      setSubiendoFoto(null);
    }
  }
  // --- Varios productos de una vez: las fotos que manda juntas o los que pide en palabras. ---
  // Las fotos no se guardan en el navegador: viven en esta visita, por la clave de su fila.
  const fotosDelLote = useRef(new Map<string, File>());
  const [, setFotosCambiaron] = useState(0);
  const claveDeFila = () => `fila-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  /** Las fotos que eligió en el teléfono: Catalia pregunta por cada una qué es, su sección y su nombre comercial. */
  function recibirFotos(lista: File[]) {
    if (lista.length === 0) return;
    const { aceptadas, problemas, sobran } = revisarFotosDelLote(lista);
    if (problemas.length > 0) agregar(mensaje('jefe', `No puedo usar ${problemas.length === 1 ? 'esta foto' : 'estas fotos'}. ${problemas.join(' ')}`));
    if (aceptadas.length === 0) return;
    const filas = aceptadas.map((archivo) => {
      const clave = claveDeFila();
      fotosDelLote.current.set(clave, archivo);
      return filaDeLote(clave, { foto: archivo.name });
    });
    setFotosCambiaron((n) => n + 1);
    const una = aceptadas.length === 1;
    agregar(
      mensaje('persona', una ? 'Te mando la foto de un producto' : `Te mando ${aceptadas.length} fotos de productos`),
      mensaje('jefe', `${una ? 'Recibí tu foto.' : `Recibí ${aceptadas.length} fotos.`} Cuéntame de ${una ? 'ella' : 'cada una'} qué es, a cuánto lo vendes, en qué sección va y si sabes su nombre comercial. ${una ? 'Lo agrego' : 'Los agrego todos juntos'} con un toque.${sobran > 0 ? ` Tomé las primeras ${FOTOS_POR_LOTE}; mándame las otras ${sobran} después.` : ''}`, {
        interactivo: { tipo: 'lote', filas },
      }),
    );
  }
  function cambiarFila(id: string, clave: string, cambio: Partial<FilaDeLote>) {
    actualizar(id, (i) => (i.tipo === 'lote' ? { ...i, filas: i.filas.map((f) => (f.clave === clave ? { ...f, ...cambio } : f)) } : i));
  }
  function quitarFila(id: string, clave: string) {
    fotosDelLote.current.delete(clave);
    actualizar(id, (i) => (i.tipo === 'lote' ? { ...i, filas: i.filas.filter((f) => f.clave !== clave) } : i));
  }
  function volverAElegirFoto(clave: string, archivo: File) {
    const [problema] = revisarFotosDelLote([archivo]).problemas;
    if (problema) return agregar(mensaje('jefe', problema));
    fotosDelLote.current.set(clave, archivo);
    setFotosCambiaron((n) => n + 1);
  }
  const bloqueoDelLote = puedeAgregarProductos(situacion.ejecucion ?? null) ? null
    : situacion.ejecucion?.etapa === 'exportacion' ? 'Tu catálogo se está armando. Podrás agregarlos apenas termine.'
      : 'Podrás agregarlos en cuanto tu equipo tenga lista tu marca y ordene tus productos.';
  /** Agrega todos los productos del lote: las secciones nuevas primero, después los productos con sus fotos a la vez. */
  async function agregarLote(id: string, filas: FilaDeLote[]) {
    actualizar(id, (i) => ({ ...i, estado: 'agregando' } as Interactivo));
    try {
      const creadas = [];
      for (const nombre of seccionesNuevas(filas, situacion.catalogo.categorias)) creadas.push(await servicio.crearSeccion(negocio.id, nombre));
      const secciones = [...situacion.catalogo.categorias, ...creadas];
      const resultados = await alAgregarProductos(filas.map((f) => productoDeFila(f, seccionDeFila(f, secciones), fotosDelLote.current.get(f.clave) ?? null)));
      const bien = resultados.flatMap((r, n) => (r.producto ? [{ fila: filas[n]!, producto: r.producto }] : []));
      const mal = resultados.flatMap((r, n) => (r.error ? [{ fila: filas[n]!, nombre: r.nombre, error: r.error }] : []));
      for (const { fila } of bien) fotosDelLote.current.delete(fila.clave);
      const nombres = enumerar(bien.map((b) => b.producto.nombre));
      // Los que no se pudieron agregar se quedan en la tarjeta para intentarlo otra vez.
      actualizar(id, (i) => (i.tipo === 'lote'
        ? mal.length > 0
          ? { ...i, filas: mal.map((m) => m.fila), estado: undefined }
          : { ...i, estado: 'listo', resumen: `Agregaste ${nombres}.` }
        : i));
      if (bien.length > 0) {
        const avisos = bien.flatMap((b) => (b.producto.aviso ? [b.producto.aviso] : []));
        agregar(mensaje('equipo', `Agregué ${nombres}. Escribo ${bien.length === 1 ? 'su ficha' : 'sus fichas'} y preparo ${bien.length === 1 ? 'su imagen' : 'sus imágenes'}.${avisos.length > 0 ? ` ${avisos.join(' ')}` : ''}`, { quien: QUIEN_HACE.agregar_producto }));
      }
      if (mal.length > 0) {
        const motivos = [...new Set(mal.map((m) => m.error))];
        agregar(mensaje('jefe', motivos.length === 1 && mal.length > 1
          ? `No pude agregar ${enumerar(mal.map((m) => m.nombre))}: ${motivos[0]}`
          : mal.map((m) => `No pude agregar ${m.nombre}: ${m.error}`).join(' ')));
      }
      if (bien.length > 1) abrirEstilo(bien.map((b) => b.producto.id), true);
    } catch (e) {
      actualizar(id, (i) => ({ ...i, estado: undefined } as Interactivo));
      agregar(mensaje('jefe', `No pude agregar tus productos: ${(e as Error).message}`));
    }
  }

  // --- El mismo estilo de foto de catálogo para varias fotos a la vez. ---
  // Qué tarjeta de estilo espera cada producto mientras se crea su foto.
  const estiloEnCurso = useRef(new Map<string, string>());
  function abrirEstilo(seleccion: string[], despuesDeAgregar = false) {
    agregar(mensaje('jefe', despuesDeAgregar
      ? '¿Quieres que todas se vean con un mismo estilo de foto de catálogo? Cuando tu equipo tenga sus imágenes, elige el estilo aquí.'
      : 'Elige las fotos y un estilo: les doy a todas la misma foto de catálogo, con tu producto tal como es.', {
      interactivo: { tipo: 'estilo', seleccion },
    }));
  }
  const fotosParaEstilo: FotoParaEstilo[] = negocio.productos.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    foto_url: p.foto_url,
    motivo: motivoSinEstilo(p, situacion.piezas, situacion.escenas),
  }));
  const estilosDeCatalogo = useMemo(() => estilosParaElegir(guiaDelRubro(negocio.rubro)?.id ?? null, 'producto'), [negocio.rubro]);
  const nivelDeEscenas = negocio.nivel_detalle ?? NIVEL_POR_DEFECTO;
  function terminoUnaFoto(productoId: string, motivo: string | null) {
    const id = estiloEnCurso.current.get(productoId);
    if (!id) return false;
    estiloEnCurso.current.delete(productoId);
    const nombre = negocio.productos.find((p) => p.id === productoId)?.nombre ?? 'Un producto';
    actualizar(id, (i) => (i.tipo === 'estilo'
      ? motivo
        ? { ...i, fallidos: [...(i.fallidos ?? []).filter((f) => f.id !== productoId), { id: productoId, nombre, motivo }] }
        : { ...i, listos: [...new Set([...(i.listos ?? []), productoId])] }
      : i));
    return true;
  }
  async function darEstilo(id: string, seleccion: string[], estilo: NonNullable<Extract<Interactivo, { tipo: 'estilo' }>['estilo']>) {
    const elegidos = seleccion.filter((pid) => fotosParaEstilo.some((f) => f.id === pid && !f.motivo)).slice(0, FOTOS_POR_LOTE);
    if (elegidos.length === 0) return;
    actualizar(id, (i) => ({ ...i, seleccion: elegidos, estado: 'creando', listos: [], fallidos: [] } as Interactivo));
    const cola = [...elegidos];
    // Dos a la vez: así no se satura el modelo de imágenes y cada foto llega pronto.
    const trabajar = async () => {
      for (let pid = cola.shift(); pid; pid = cola.shift()) {
        esperandoEscenas.current.set(pid, situacion.escenas?.[pid]?.length ?? 0);
        estiloEnCurso.current.set(pid, id);
        try {
          await servicio.generarEscena(negocio.id, pid, undefined, nivelDeEscenas, 'catalogo', estilo);
        } catch (e) {
          esperandoEscenas.current.delete(pid);
          terminoUnaFoto(pid, (e as Error).message);
        }
      }
    };
    await Promise.all([trabajar(), trabajar()]);
  }
  // Cuando todas las fotos de una tarjeta de estilo terminaron, Catalia lo cuenta una sola vez.
  useEffect(() => {
    for (const m of mensajes) {
      const i = m.interactivo;
      if (i?.tipo !== 'estilo' || i.estado !== 'creando') continue;
      const listos = i.listos ?? [];
      const fallidos = i.fallidos ?? [];
      if (listos.length + fallidos.length < i.seleccion.length) continue;
      actualizar(m.id, (x) => ({ ...x, estado: 'listo' } as Interactivo));
      const nombre = i.estilo ? DEFINICIONES_DE_ESTILO[i.estilo].nombre : 'el estilo que elegiste';
      if (listos.length > 0) {
        agregar({
          ...mensaje('equipo', `${listos.length === 1 ? 'Lista' : 'Listas'} ${cuantasFotos(listos.length)} con ${nombre}. Ya están en tu catálogo, todas con el mismo estilo.`, {
            quien: 'Prepara tus imágenes',
            tarjeta: { tipo: 'resultado', titulo: nombre, filas: [enumerar(listos.map((pid) => negocio.productos.find((p) => p.id === pid)?.nombre ?? '').filter(Boolean))], destino: 'imagenes', boton: 'Verlas en Imágenes' },
          }),
          id: `estilo:listo:${m.id}`,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mensajes]);
  // Si se recargó la página a mitad de algo, la tarjeta no se queda esperando para siempre.
  useEffect(() => {
    setMensajes((antes) => antes.map((m) => (
      m.interactivo?.tipo === 'estilo' && m.interactivo.estado === 'creando'
        ? { ...m, interactivo: { ...m.interactivo, estado: 'listo' } }
        : m.interactivo?.tipo === 'lote' && m.interactivo.estado === 'agregando'
          ? { ...m, interactivo: { ...m.interactivo, estado: 'listo', resumen: 'Se recargó la página mientras los agregaba: revisa tu catálogo.' } }
          : m
    )));
  }, []);

  useEffect(() => {
    if (!guia || guia.fotos !== 'pendiente' || !alCambiarGuia) return;
    const tarjetas = new Map(mensajes.flatMap((m) => (m.interactivo?.tipo === 'fotos' ? [[m.interactivo.productoId, m.interactivo] as const] : [])));
    const propias = negocio.productos.filter((p) => p.foto_url && !tarjetas.has(p.id));
    if (propias.length > 0 && !mensajes.some((m) => m.id === 'guia:fotos:propias')) {
      agregar({ ...mensaje('jefe', `Para ${enumerar(propias.map((p) => p.nombre))} uso las fotos que me mandaste.`), id: 'guia:fotos:propias' });
    }
    const siguiente = negocio.productos.find((p) => (!p.foto_url || tarjetas.has(p.id)) && tarjetas.get(p.id)?.elegida === undefined);
    if (!siguiente) {
      agregar({ ...mensaje('jefe', 'Listo con las fotos. Ahora vamos con los colores de tu marca: en cuanto tu equipo los tenga, te muestro tres paletas para elegir.'), id: 'guia:fotos:listas' });
      alCambiarGuia({ ...guia, fotos: 'lista' });
      return;
    }
    const id = `guia:foto:${siguiente.id}`;
    if (tarjetas.has(siguiente.id) || buscandoFotos.current.has(siguiente.id)) return;
    buscandoFotos.current.add(siguiente.id);
    agregar({ ...mensaje('jefe', `Estoy buscando fotos para ${siguiente.nombre}…`, { interactivo: { tipo: 'fotos', productoId: siguiente.id, nombre: siguiente.nombre, opciones: [], buscando: true } }), id });
    servicio.buscarFotosParaNuevo(negocio.id, { nombre: siguiente.nombre })
      .then(({ fotos }) => {
        const opciones = fotos.slice(0, 4);
        actualizar(id, (i) => ({ ...i, opciones, buscando: false } as Interactivo), opciones.length > 0
          ? `¿Cuál de estas fotos va mejor con ${siguiente.nombre}? Tócala para usarla.`
          : `No encontré fotos de ${siguiente.nombre}. Puedes subir la tuya o seguir sin foto.`);
        if (eligeCatalia.current && opciones[0]) void elegirFoto(id, siguiente.id, opciones[0], 0);
        else if (eligeCatalia.current) actualizar(id, (i) => ({ ...i, elegida: 'ninguna' } as Interactivo));
      })
      .catch((e: Error) => {
        actualizar(id, (i) => ({ ...i, buscando: false } as Interactivo), `No pude buscar fotos de ${siguiente.nombre} (${e.message}). Puedes subir la tuya o seguir sin foto.`);
        if (eligeCatalia.current) actualizar(id, (i) => ({ ...i, elegida: 'ninguna' } as Interactivo));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guia, mensajes, negocio.productos]);

  // Si la marca se aprobó desde la página, los pasos de Catalia ya no esperan nada.
  useEffect(() => {
    const etapa = situacion.ejecucion?.etapa;
    if (!guia || !alCambiarGuia || guia.paleta === 'lista' || !etapa || etapa === 'marca' || etapa === 'aprobacion_marca') return;
    alProbarPaleta?.(null);
    alCambiarGuia({ ...guia, fotos: 'lista', paleta: 'lista' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guia, situacion.ejecucion?.etapa]);

  // --- Paso 2 de Catalia: tres paletas para elegir, que se ven en la página al tocarlas. ---
  const propuesta = useMemo(() => [...situacion.marcas].filter((m) => m.estado === 'propuesta').sort((a, b) => b.version - a.version)[0] ?? null, [situacion.marcas]);
  useEffect(() => {
    if (!guia || guia.fotos !== 'lista' || guia.paleta !== 'pendiente' || esperandoManual.current) return;
    if (situacion.ejecucion?.etapa !== 'aprobacion_marca' || !propuesta) return;
    const id = `guia:paletas:${propuesta.id}`;
    if (mensajes.some((m) => m.id === id)) return;
    const opciones = paletasParaElegir(propuesta, { delLogo: guia.logo && propuesta.version === 1 });
    agregar({
      ...mensaje('jefe', `Tu equipo propone un estilo ${propuesta.estilo.toLowerCase()}. Elige los colores de tu marca: toca una paleta para verla en tu página y confírmala cuando te guste.`, {
        interactivo: { tipo: 'paletas', marcaId: propuesta.id, opciones },
      }),
      id,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guia, propuesta, situacion.ejecucion?.etapa]);
  function probarPaleta(id: string, indice: number, paleta: Marca['paleta']) {
    actualizar(id, (i) => ({ ...i, elegida: indice } as Interactivo));
    alProbarPaleta?.(paleta);
  }
  async function confirmarPaleta(id: string, marcaId: string, indice: number, nombre: string, paleta: Marca['paleta']) {
    if (!guia || !alCambiarGuia) return;
    const base = situacion.marcas.find((m) => m.id === marcaId);
    if (!base) return;
    setOcupado(id);
    try {
      if (indice === 0) {
        await servicio.aprobarMarca(negocio.id, marcaId);
      } else {
        // La paleta elegida queda como una versión hecha a mano de la misma propuesta, y esa es la que se aprueba.
        // Se anota antes de guardar: la versión nueva puede llegar antes de que termine la llamada.
        esperandoManual.current = { desde: base.version, nombre };
        try {
          await servicio.guardarMarcaManual(negocio.id, {
            paleta, tipografias: base.tipografias, tono_voz: base.tono_voz, estilo: base.estilo, justificacion: base.justificacion, presentacion: base.presentacion ?? null,
          });
        } catch (e) {
          esperandoManual.current = null;
          throw e;
        }
        return;
      }
      cerrarPaleta(id, nombre);
    } catch (e) {
      agregar(mensaje('jefe', `No pude guardar tu paleta: ${(e as Error).message}`));
    } finally {
      if (!esperandoManual.current) setOcupado(null);
    }
  }
  const esperandoManual = useRef<{ desde: number; nombre: string } | null>(null);
  useEffect(() => {
    const espera = esperandoManual.current;
    if (!espera || !propuesta || propuesta.version <= espera.desde) return;
    esperandoManual.current = null;
    servicio.aprobarMarca(negocio.id, propuesta.id)
      .then(() => cerrarPaleta('', espera.nombre))
      .catch((e: Error) => agregar(mensaje('jefe', `No pude aprobar tu marca: ${e.message}`)))
      .finally(() => setOcupado(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propuesta]);
  function cerrarPaleta(_id: string, nombre: string) {
    if (!guia || !alCambiarGuia) return;
    setMensajes((antes) => antes.map((m) => (m.interactivo?.tipo === 'paletas' && !m.interactivo.confirmada && m.interactivo.elegida !== undefined
      ? { ...m, interactivo: { ...m.interactivo, confirmada: true } } : m)));
    alProbarPaleta?.(null);
    alCambiarGuia({ ...guia, paleta: 'lista' });
    agregar(mensaje('jefe', `Listo, tu marca va con la paleta ${nombre}. Desde aquí tu equipo sigue solo: ordena tus productos, escribe las fichas, prepara las imágenes y arma tu catálogo. Te aviso aquí cuando termine.`));
  }
  async function otraPropuesta() {
    setOcupado('otra');
    alProbarPaleta?.(null);
    try {
      await servicio.pedirOtraPropuesta(negocio.id);
      agregar(mensaje('jefe', 'Le pedí otra propuesta a tu equipo. Te muestro los colores en cuanto la tenga.'));
    } catch (e) {
      agregar(mensaje('jefe', `No pude pedir otra propuesta: ${(e as Error).message}`));
    } finally {
      setOcupado(null);
    }
  }

  useEffect(() => {
    const ul = lista.current;
    if (ul) ul.scrollTop = ul.scrollHeight;
  }, [mensajes, pensando]);

  // Lo que cada ayudante deja listo entra a la conversación una sola vez (el id lo recuerda aunque se recargue la página).
  const equipo = useMemo(() => resumirEquipo(situacion.ejecucion, situacion.pasos, { automatico: true }), [situacion]);
  useEffect(() => {
    const nuevos: MensajeDeConversacion[] = [];
    for (const m of equipo.miembros) {
      if (m.estado === 'listo') {
        const decision = decisionDe(m.id, situacion);
        if (!decision && m.id !== 'catalogo') continue;
        // Lo que decidió, sin el traspaso entre ayudantes: a quien no sabe de agentes eso no le dice nada.
        nuevos.push({ ...mensaje('equipo', decision || 'Armé tu catálogo.', { quien: m.nombre }), id: `equipo:${m.id}:listo` });
      } else if (m.estado === 'fallo') {
        nuevos.push({ ...mensaje('equipo', `${m.texto} Toca "Intentar de nuevo" en tu equipo, abajo.`, { quien: m.nombre }), id: `equipo:${m.id}:fallo:${situacion.pasos.length}` });
      }
    }
    if (equipo.terminado) {
      const activos = negocio.productos.length;
      const secciones = situacion.catalogo.categorias.filter((c) => c.padre_id === null).length;
      nuevos.push({
        ...mensaje('jefe', `Terminamos. ${negocio.nombre} ya tiene todo listo para vender.`, {
          tarjeta: {
            tipo: 'resultado',
            titulo: 'Tu catálogo',
            filas: [`${activos} ${activos === 1 ? 'producto' : 'productos'} en ${secciones} ${secciones === 1 ? 'sección' : 'secciones'}`, 'Con fichas, precios y tu marca'],
            destino: 'catalogo',
            boton: 'Ver mi catálogo',
          },
        }),
        id: 'resultado:catalogo',
      }, {
        ...mensaje('jefe', '¿Cómo quieres tu catálogo en PDF? Te sugiero estos diseños para tu negocio, con tus colores y tu logo. Toca uno.', { interactivo: { tipo: 'catalogo' } }),
        id: 'resultado:pdf',
      }, {
        ...mensaje('jefe', 'Y esto es para llevártelo:', {
          tarjeta: {
            tipo: 'resultado',
            titulo: 'Tus descargas y tu plan',
            filas: ['Catálogo en PDF y hoja de cálculo', 'Imágenes para Instagram, Facebook y WhatsApp', 'Plan de 7 publicaciones para esta semana'],
            destino: 'descargas',
            boton: 'Descargar todo',
          },
        }),
        id: 'resultado:descargas',
      }, {
        ...mensaje('jefe', 'Así se verá cuando lo compartas en tus redes y en WhatsApp:', { interactivo: { tipo: 'redes' } }),
        id: 'resultado:redes',
      }, {
        ...mensaje('jefe', '¿Quieres ajustar algún producto? Toca uno y lo abro en el editor de su ficha, toca 📷 Foto para ponerle tu foto o 🎨 para darles a varias el mismo estilo.', { interactivo: { tipo: 'editar' } }),
        id: 'resultado:editar',
      });
    }
    if (nuevos.length > 0) agregar(...nuevos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipo, situacion, negocio.productos.length]);

  // Una imagen pedida por la conversación: apenas está lista, se usa como imagen del producto en el catálogo.
  useEffect(() => {
    for (const [productoId, antes] of esperandoEscenas.current) {
      const escenas = situacion.escenas?.[productoId] ?? [];
      const nueva = escenas.length > antes ? escenas[escenas.length - 1] : null;
      if (!nueva || nueva.estado === 'generando') continue;
      esperandoEscenas.current.delete(productoId);
      const nombre = negocio.productos.find((p) => p.id === productoId)?.nombre ?? 'tu producto';
      const pieza = situacion.piezas.find((p) => p.producto_id === productoId);
      // Una foto de una tarjeta de estilo se cuenta en su tarjeta, no con un mensaje por foto.
      const deUnEstilo = estiloEnCurso.current.has(productoId);
      if (nueva.estado === 'fallida') {
        if (!terminoUnaFoto(productoId, 'No se pudo crear la foto. Prueba otra vez.')) {
          agregar(mensaje('equipo', `No pude crear la imagen de ${nombre}. Prueba de nuevo con otra idea.`, { quien: 'Prepara tus imágenes' }));
        }
      } else if (pieza && deUnEstilo) {
        void servicio.usarEscena(negocio.id, pieza.id, nueva.id)
          .then(() => terminoUnaFoto(productoId, null))
          .catch((e: Error) => terminoUnaFoto(productoId, `La foto está lista, pero no pude ponerla en el catálogo: ${e.message}`));
      } else if (deUnEstilo) {
        terminoUnaFoto(productoId, null);
      } else if (pieza) {
        void servicio.usarEscena(negocio.id, pieza.id, nueva.id)
          .then(() => agregar(mensaje('equipo', `Lista la imagen nueva de ${nombre}. Ya la puse en tu catálogo.`, { quien: 'Prepara tus imágenes', tarjeta: { tipo: 'resultado', titulo: nombre, filas: [nueva.idea ? `Idea: ${nueva.idea}` : 'Imagen con IA'], destino: 'imagenes', boton: 'Verla en Imágenes' } })))
          .catch((e: Error) => agregar(mensaje('equipo', `La imagen de ${nombre} está lista, pero no pude ponerla en el catálogo: ${e.message}`, { quien: 'Prepara tus imágenes' })));
      }
    }
  }, [situacion, servicio, negocio.id, negocio.productos]);

  /** Productos por los dos nombres que pueden usar: el que dio la persona y el de su ficha. */
  const candidatos = useMemo(() => {
    const fichas = new Map(fichasVigentes(situacion.catalogo.fichas).map((f) => [f.producto_id, f.nombre]));
    const todos: { p: ProductoGuardado; retirado: boolean }[] = [
      ...negocio.productos.map((p) => ({ p, retirado: false })),
      ...(negocio.retirados ?? []).map((p) => ({ p, retirado: true })),
    ];
    return todos.flatMap(({ p, retirado }) => {
      const deFicha = fichas.get(p.id);
      return [{ nombre: p.nombre, p, retirado }, ...(deFicha && deFicha !== p.nombre ? [{ nombre: deFicha, p, retirado }] : [])];
    });
  }, [negocio, situacion.catalogo.fichas]);

  function contexto(): ContextoDelCambio {
    return {
      negocio: negocio.nombre.slice(0, 80),
      rubro: negocio.rubro.slice(0, 60),
      productos: candidatos.slice(0, 120).map((c) => ({ nombre: c.nombre.slice(0, 80), precio: c.p.precio, retirado: c.retirado })),
      secciones: situacion.catalogo.categorias.map((c) => c.nombre.slice(0, 80)).slice(0, 60),
      etapa: equipo.terminado ? 'terminado' : 'trabajando',
    };
  }

  /** Hace una acción del Jefe con los mismos caminos de las pantallas. Devuelve qué pasó, para contarlo. */
  async function hacer(accion: Exclude<AccionDelJefe, { tipo: 'agregar_producto' }>): Promise<string> {
    if (accion.tipo === 'responder') return accion.texto;
    const encontrado = buscarProducto(accion.producto, candidatos);
    if (!encontrado) return `No encontré "${accion.producto}" en tu catálogo.`;
    const { p } = encontrado;
    switch (accion.tipo) {
      case 'cambiar_precio':
        await alEditarEtiqueta(p.id, { precio: accion.precio, insignia: p.insignia ?? null });
        return `Listo: ${p.nombre} ahora cuesta ${accion.precio ?? 'sin precio'}. Se ve así en el catálogo, las imágenes y las descargas.`;
      case 'poner_insignia':
        await alEditarEtiqueta(p.id, { precio: p.precio, insignia: accion.insignia });
        return accion.insignia ? `Puse "${accion.insignia}" en ${p.nombre}.` : `Quité el aviso de ${p.nombre}.`;
      case 'quitar_producto':
        await alCambiarEstado(p.id, 'retirado');
        return `Saqué ${p.nombre} del catálogo. Si lo quieres de vuelta, dímelo.`;
      case 'volver_a_agregar':
        await alCambiarEstado(p.id, 'activo');
        return `${p.nombre} volvió a tu catálogo.`;
      case 'renombrar': {
        const ficha = fichasVigentes(situacion.catalogo.fichas).find((f) => f.producto_id === p.id);
        if (!ficha) return `La ficha de ${p.nombre} todavía se está escribiendo. Pídemelo cuando esté lista.`;
        await servicio.editarFicha(negocio.id, p.id, { nombre: accion.nombre, descripcion: ficha.descripcion, caracteristicas: ficha.caracteristicas, no_confirmados: ficha.no_confirmados });
        return `Ahora ${p.nombre} se llama ${accion.nombre} en tu catálogo.`;
      }
      case 'mover_de_seccion': {
        const seccion = situacion.catalogo.categorias.find((c) => c.nombre === accion.seccion)
          ?? situacion.catalogo.categorias.find((c) => c.nombre.toLowerCase() === accion.seccion.toLowerCase());
        if (!seccion) return `No encontré la sección "${accion.seccion}".`;
        await servicio.moverProducto(negocio.id, p.id, seccion.id);
        return `Pasé ${p.nombre} a ${seccion.nombre}.`;
      }
      case 'nueva_imagen': {
        esperandoEscenas.current.set(p.id, situacion.escenas?.[p.id]?.length ?? 0);
        try {
          await servicio.generarEscena(negocio.id, p.id, accion.idea || undefined, undefined, 'catalogo');
        } catch (e) {
          esperandoEscenas.current.delete(p.id);
          throw e;
        }
        return `Estoy creando una imagen nueva de ${p.nombre}${accion.idea ? ` (${accion.idea})` : ''}. Te aviso aquí cuando esté.`;
      }
    }
  }

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    const dicho = texto.trim();
    if (dicho.length < 2 || pensando) return;
    agregar(mensaje('persona', dicho));
    setTexto('');
    setPensando('Viendo a quién le paso tu pedido…');
    try {
      const { resultado } = await servicio.entenderCambio(negocio.id, dicho, contexto());
      agregar(mensaje('jefe', resultado.mensaje));
      const porAgregar: Extract<AccionDelJefe, { tipo: 'agregar_producto' }>[] = [];
      for (const accion of resultado.acciones) {
        if (accion.tipo === 'responder' && resultado.acciones.length === 1 && accion.texto === resultado.mensaje) continue;
        // Los productos nuevos no se agregan a ciegas: antes Catalia pregunta su sección y su nombre comercial.
        if (accion.tipo === 'agregar_producto') {
          porAgregar.push(accion);
          continue;
        }
        setPensando('Tu equipo está en eso…');
        try {
          const hecho = await hacer(accion);
          agregar(mensaje(accion.tipo === 'responder' ? 'jefe' : 'equipo', hecho, accion.tipo === 'responder' ? {} : { quien: QUIEN_HACE[accion.tipo] }));
        } catch (error) {
          agregar(mensaje('jefe', `No se pudo: ${(error as Error).message}`));
        }
      }
      if (porAgregar.length > 0) {
        const uno = porAgregar.length === 1;
        agregar(mensaje('jefe', `Antes de ${uno ? 'agregarlo' : 'agregarlos'}, dime en qué sección va ${uno ? '' : 'cada uno '}y si sabes su nombre comercial. Si tienes ${uno ? 'su foto' : 'sus fotos'}, mándamelas con 📷.`, {
          interactivo: {
            tipo: 'lote',
            filas: porAgregar.map((a) => filaDeLote(claveDeFila(), { tipo: a.tipo_oferta, nombre: a.nombre, precio: a.precio === null ? '' : String(a.precio), notas: a.notas ?? '' })),
          },
        }));
      }
    } catch (error) {
      agregar(mensaje('jefe', `No pude entender tu pedido ahora: ${(error as Error).message}`));
    } finally {
      setPensando(null);
    }
  }

  const trabajando = !equipo.terminado && !equipo.hayFallo;
  const estado = trabajando ? 'Trabajando solos en tu negocio. Pide cambios cuando quieras.' : equipo.terminado ? 'Todo listo. Pide cambios en tus palabras.' : 'Algo se detuvo; mira tu equipo en la página.';

  // Lo que llegó mientras la ventana estaba cerrada: se cuenta en el botón y el último se asoma a su lado.
  const ultimo = [...mensajes].reverse().find((m) => m.de !== 'persona');
  const sinLeer = mensajes.slice(vistos).filter((m) => m.de !== 'persona').length;
  useEffect(() => {
    if (abierta) setVistos(mensajes.length);
  }, [abierta, mensajes.length]);
  useEffect(() => {
    if (abierta || !ultimo || ultimo.id === asomoCerrado) return;
    if (sinLeer === 0) return;
    setAsomo(ultimo.id);
    const t = window.setTimeout(() => setAsomo(null), 8000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ultimo?.id, abierta]);

  function abrir() {
    abiertaPorPersona.current = true;
    setAbierta(true);
    setAsomo(null);
  }
  function cerrar() {
    // Una paleta que solo se estaba probando no queda puesta.
    if (mensajes.some((m) => m.interactivo?.tipo === 'paletas' && m.interactivo.elegida !== undefined && !m.interactivo.confirmada) && ocupado === null) {
      alProbarPaleta?.(null);
      setMensajes((antes) => antes.map((m) => (m.interactivo?.tipo === 'paletas' && !m.interactivo.confirmada ? { ...m, interactivo: { ...m.interactivo, elegida: undefined } } : m)));
    }
    setAbierta(false);
    window.requestAnimationFrame(() => botonFlotante.current?.focus());
  }

  // Al abrir, el foco va a escribir; Escape cierra; en el celular el foco no se escapa de la hoja.
  useEffect(() => {
    if (!abierta) return;
    // Solo cuando la persona la abre: si empieza abierta al cargar, el foco se queda en la página.
    if (abiertaPorPersona.current) ventana.current?.querySelector<HTMLInputElement>('#pedido-al-jefe')?.focus({ preventScroll: true });
    abiertaPorPersona.current = false;
    const ul = lista.current;
    if (ul) ul.scrollTop = ul.scrollHeight;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        cerrar();
        return;
      }
      if (e.key !== 'Tab' || ancho || !ventana.current) return;
      const enfocables = [...ventana.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null || el.closest('label'));
      if (enfocables.length === 0) return;
      const primero = enfocables[0]!;
      const ultimoEl = enfocables[enfocables.length - 1]!;
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimoEl.focus();
      } else if (!e.shiftKey && document.activeElement === ultimoEl) {
        e.preventDefault();
        primero.focus();
      }
    }
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta, ancho]);

  // En el celular la hoja tapa la página: mientras está abierta, la página de atrás no se desplaza.
  useEffect(() => {
    if (!abierta || ancho) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = antes; };
  }, [abierta, ancho]);

  /** Una tarjeta lleva a una parte de la página: en el celular la hoja se cierra para que se vea. */
  function irDesdeTarjeta(destino: NonNullable<Tarjeta['destino']>) {
    if (!ancho) setAbierta(false);
    irA(destino, alIr);
  }


  /** La foto que quedó para cada producto: la suya o la que eligió aquí. */
  const imagenesElegidas = useMemo(() => Object.fromEntries(mensajes.flatMap((m) => (
    m.interactivo?.tipo === 'fotos' && typeof m.interactivo.elegida === 'number' && m.interactivo.opciones[m.interactivo.elegida]
      ? [[m.interactivo.productoId, m.interactivo.opciones[m.interactivo.elegida]!.imagen_url]] : []
  ))), [mensajes]);
  const marcaAprobada = situacion.marcas.find((m) => m.estado === 'aprobada') ?? null;
  // El diseño del catálogo en PDF: el mismo que en "Visualizar catálogo".
  const [entregas, cambiarEntregas] = useEntregas(negocio.id);
  const estiloDeMarca = marcaAprobada?.presentacion?.estilo ?? undefined;
  const coloresDelChat = useMemo(() => (marcaAprobada ? coloresDeMarca({ marca: marcaAprobada }) : COLORES_NEUTROS), [marcaAprobada]);

  /** Lo que se toca dentro de la conversación: fotos, paletas, las vistas en redes y editar un producto. */
  function bloque(id: string, i: Interactivo) {
    const chip = 'inline-flex min-h-10 items-center rounded-xl bg-white px-3 text-sm font-medium ring-1 ring-black/15 transition hover:ring-stone-400 disabled:opacity-50';
    if (i.tipo === 'fotos') {
      const decidido = i.elegida !== undefined;
      if (i.buscando) return null;
      if (decidido) {
        const texto = i.elegida === 'propia' ? 'Usarás tu foto.' : i.elegida === 'ninguna' ? 'Sin foto por ahora: el equipo prepara una imagen.' : null;
        const elegida = typeof i.elegida === 'number' ? i.opciones[i.elegida] : null;
        return elegida
          ? <img src={elegida.imagen_url} alt={`Foto elegida para ${i.nombre}`} className="h-20 w-20 rounded-xl object-cover ring-2 ring-emerald-500" />
          : <p className="text-sm text-stone-600">{texto}</p>;
      }
      return (
        <div className="space-y-2">
          {i.opciones.length > 0 && (
            <ul aria-label={`Fotos para ${i.nombre}`} className="grid grid-cols-2 gap-2">
              {i.opciones.map((f, n) => (
                <li key={f.imagen_url}>
                  <button type="button" onClick={() => void elegirFoto(id, i.productoId, f as FotoParaNuevo, n)} className="group block w-full overflow-hidden rounded-xl bg-white text-left ring-1 ring-black/10 transition hover:ring-2 hover:ring-stone-900 focus-visible:ring-2 focus-visible:ring-stone-900">
                    <img src={f.imagen_url} alt={`Opción ${n + 1} para ${i.nombre}`} loading="lazy" className="aspect-square w-full object-cover" />
                    <span className="block truncate px-2 py-1 text-xs text-stone-500">{f.dominio || 'Foto de ejemplo'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <label className={`${chip} cursor-pointer focus-within:ring-2 focus-within:ring-stone-900`}>
              📎 Subir mi foto
              <input type="file" accept="image/jpeg,image/png,image/heic,image/heif" className="sr-only" onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = '';
                if (archivo) void subirFotoPropia(id, i.productoId, archivo);
              }} />
            </label>
            <button type="button" className={chip} onClick={() => actualizar(id, (x) => ({ ...x, elegida: 'ninguna' } as Interactivo))}>Sin foto</button>
            {i.opciones.length > 0 && (
              <button type="button" className={chip} onClick={() => {
                eligeCatalia.current = true;
                void elegirFoto(id, i.productoId, i.opciones[0] as FotoParaNuevo, 0);
              }}>Elige tú las demás</button>
            )}
          </div>
        </div>
      );
    }
    if (i.tipo === 'paletas') {
      if (i.confirmada) {
        const elegida = i.opciones[i.elegida ?? 0];
        return elegida ? <Muestras paleta={elegida.paleta} nombre={`Paleta ${elegida.nombre}, elegida`} /> : null;
      }
      const actual = situacion.marcas.find((m) => m.id === i.marcaId);
      const vigente = actual?.estado === 'propuesta' && situacion.ejecucion?.etapa === 'aprobacion_marca';
      return (
        <div className="space-y-2">
          <div role="radiogroup" aria-label="Paletas para tu marca" className="space-y-2">
            {i.opciones.map((o, n) => (
              <button
                key={o.nombre}
                type="button"
                role="radio"
                aria-checked={i.elegida === n}
                disabled={!vigente || ocupado !== null}
                onClick={() => probarPaleta(id, n, o.paleta as Marca['paleta'])}
                className={`block w-full rounded-2xl bg-white p-3 text-left ring-1 transition disabled:opacity-60 ${i.elegida === n ? 'ring-2 ring-stone-900' : 'ring-black/10 hover:ring-stone-400'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{o.nombre}</span>
                  {i.elegida === n && <span className="text-xs font-semibold text-emerald-700">Viéndola en tu página</span>}
                </span>
                <span className="mb-2 block text-sm text-stone-600">{o.detalle}</span>
                <Muestras paleta={o.paleta} nombre={`Colores de la paleta ${o.nombre}`} />
              </button>
            ))}
          </div>
          {vigente && (
            <div className="flex flex-wrap gap-2">
              <Boton
                type="button"
                disabled={i.elegida === undefined || ocupado !== null}
                cargando={ocupado === id}
                onClick={() => i.elegida !== undefined && void confirmarPaleta(id, i.marcaId, i.elegida, i.opciones[i.elegida]!.nombre, i.opciones[i.elegida]!.paleta as Marca['paleta'])}
              >
                {i.elegida === undefined ? 'Toca una paleta para verla' : 'Usar esta paleta'}
              </Boton>
              <button type="button" className={chip} disabled={ocupado !== null} onClick={() => void otraPropuesta()}>Otra propuesta</button>
            </div>
          )}
        </div>
      );
    }
    if (i.tipo === 'catalogo') {
      const { diseno, porPagina } = disenoElegido(entregas, negocio.rubro, estiloDeMarca);
      if (i.armado) return <p className="text-sm text-stone-600">Elegiste {diseno.nombre}, {porPagina} por página.</p>;
      return (
        <div className="space-y-2">
          <EleccionDeDiseno eleccion={entregas} alCambiar={cambiarEntregas} rubro={negocio.rubro} estilo={estiloDeMarca} colores={coloresDelChat} grupo="diseno-con-catalia" compacta />
          <Boton tamano="sm" onClick={() => {
            actualizar(id, (x) => ({ ...x, armado: true } as Interactivo));
            agregar({ ...mensaje('jefe', `Aquí tienes tu catálogo en PDF con el diseño ${diseno.nombre}. Tócalo para verlo y descargarlo.`, { interactivo: { tipo: 'pdf' } }), id: `resultado:pdf:${Date.now()}` });
          }}>Armar mi catálogo</Boton>
        </div>
      );
    }
    if (i.tipo === 'pdf') {
      const { diseno, porPagina } = disenoElegido(entregas, negocio.rubro, estiloDeMarca);
      return (
        <div className="space-y-2">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              if (!ancho) setAbierta(false);
              pedirVistaDelCatalogo('vista');
            }}
            className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left shadow-sm ring-1 ring-black/10 transition hover:ring-stone-400"
          >
            <MiniaturaDeDiseno id={diseno.id} porPagina={porPagina} colores={coloresDelChat} className="w-14 shrink-0 rounded-md bg-stone-100 p-1" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">Catálogo de {negocio.nombre} (PDF)</span>
              <span className="block text-xs text-stone-600">Diseño {diseno.nombre} · {porPagina} por página</span>
              <span className="mt-1 block text-xs font-semibold text-stone-900">Toca para verlo y descargarlo</span>
            </span>
            <span aria-hidden="true" className="text-xl text-stone-500">▤</span>
          </button>
          <button type="button" className={chip} onClick={() => {
            if (!ancho) setAbierta(false);
            pedirVistaDelCatalogo('diseno');
          }}>Cambiar diseño</button>
        </div>
      );
    }
    if (i.tipo === 'lote') {
      return (
        <TarjetaDeLote
          filas={i.filas}
          archivos={fotosDelLote.current}
          secciones={situacion.catalogo.categorias}
          estado={i.estado}
          resumen={i.resumen}
          bloqueo={bloqueoDelLote}
          alCambiar={(clave, cambio) => cambiarFila(id, clave, cambio)}
          alQuitar={(clave) => quitarFila(id, clave)}
          alVolverAElegir={volverAElegirFoto}
          alAgregar={() => void agregarLote(id, i.filas)}
        />
      );
    }
    if (i.tipo === 'estilo') {
      return (
        <TarjetaDeEstilo
          productos={fotosParaEstilo}
          seleccion={i.seleccion}
          estilo={i.estilo}
          estilos={estilosDeCatalogo}
          estado={i.estado}
          listos={i.listos}
          fallidos={i.fallidos}
          costo={(n) => costoDelEstilo(n, nivelDeEscenas)}
          alCambiar={(seleccion, estilo) => actualizar(id, (x) => ({ ...x, seleccion, ...(estilo ? { estilo } : {}) } as Interactivo))}
          alCrear={() => i.estilo && void darEstilo(id, i.seleccion, i.estilo)}
        />
      );
    }
    if (i.tipo === 'redes') {
      return <RedesEnLaConversacion negocio={negocio} situacion={situacion} marca={marcaAprobada} imagenes={imagenesElegidas} alIr={(s) => irDesdeTarjeta(s)} />;
    }
    return (
      <div className="space-y-2">
      <ul aria-label="Productos para editar" className="flex flex-wrap gap-2">
        {negocio.productos.slice(0, 12).map((p) => (
          <li key={p.id} className="flex flex-wrap gap-1.5">
            <button type="button" className={chip} onClick={() => {
              if (!ancho) setAbierta(false);
              if (alEditarFicha) alEditarFicha(p.id);
              else alIr('catalogo');
            }}>✏️ {p.nombre}</button>
            <label className={`${chip} cursor-pointer focus-within:ring-2 focus-within:ring-stone-900 ${subiendoFoto === p.id ? 'opacity-60' : ''}`}>
              {subiendoFoto === p.id ? 'Subiendo…' : '📷 Foto'}
              <input type="file" accept="image/jpeg,image/png,image/heic,image/heif" aria-label={`Agregar foto a ${p.nombre}`} className="sr-only" disabled={subiendoFoto !== null} onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = '';
                if (archivo) void ponerFotoAProducto(p.id, p.nombre, archivo);
              }} />
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className={chip} onClick={() => abrirEstilo([])}>🎨 Mismo estilo a varias fotos</button>
      </div>
    );
  }

  return (
    <>
      {/* Fondo oscuro solo en el celular, donde la conversación ocupa casi toda la pantalla. */}
      {abierta && !ancho && <div aria-hidden="true" onClick={cerrar} className="fixed inset-0 z-40 animate-desvanecer bg-stone-950/50" />}

      <section
        ref={ventana}
        id="conversacion-del-equipo"
        role="dialog"
        aria-modal={!ancho}
        aria-label="Conversación con Catalia"
        hidden={!abierta}
        className={`chat-flotante fixed inset-x-0 bottom-0 z-50 ${abierta ? 'flex' : 'hidden'} h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-stone-50 shadow-2xl ring-1 ring-black/10 lg:inset-x-auto lg:bottom-4 lg:right-4 lg:top-4 lg:h-auto lg:w-[26rem] lg:rounded-3xl`}
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-stone-300 lg:hidden" />
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">C</span>
            <span className="min-w-0">
              <span className="block font-semibold">Catalia</span>
              <span className="block truncate text-sm text-stone-600">{estado}</span>
            </span>
          </span>
          <button type="button" onClick={cerrar} aria-label="Cerrar Catalia" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-stone-600 transition hover:bg-stone-100 hover:text-stone-900">×</button>
        </header>
        <ul ref={lista} aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4">
          {mensajes.map((m) => (
            <Fragment key={m.id}>
              <Burbuja m={m} alIr={irDesdeTarjeta} />
              {m.interactivo && <li className="pl-10">{bloque(m.id, m.interactivo)}</li>}
            </Fragment>
          ))}
          {pensando && <Escribiendo texto={pensando} />}
          {!pensando && trabajando && situacion.ejecucion && <Escribiendo texto={equipo.miembros.find((m) => m.estado === 'trabajando')?.texto ?? 'Tu equipo está trabajando…'} />}
        </ul>
        <form onSubmit={enviar} className="flex shrink-0 items-end gap-2 border-t border-stone-200 bg-white px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          <label className="inline-flex h-11 shrink-0 cursor-pointer items-center rounded-xl bg-white px-3 text-sm ring-1 ring-black/15 transition hover:ring-stone-400 focus-within:ring-2 focus-within:ring-stone-900" title="Agregar productos con sus fotos (puedes elegir varias)">
            <span aria-hidden="true">📷</span>
            <span className="sr-only">Agregar productos con sus fotos (puedes elegir varias)</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const elegidas = [...(e.target.files ?? [])];
                e.target.value = '';
                recibirFotos(elegidas);
              }}
            />
          </label>
          <label htmlFor="pedido-al-jefe" className="sr-only">Pide un cambio a Catalia</label>
          <input
            id="pedido-al-jefe"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej.: sube los alfajores a 3"
            className="h-11 min-w-0 flex-1 rounded-xl border-0 bg-stone-50 px-3.5 text-base ring-1 ring-black/15 focus:ring-2 focus:ring-stone-900"
          />
          <Boton type="submit" className="h-11 shrink-0" disabled={texto.trim().length < 2 || pensando !== null} cargando={pensando !== null}>Enviar</Boton>
        </form>
      </section>

      {/* El botón flotante: está en todas las pantallas del panel y abre la conversación encima, sin salir de donde estás. */}
      {!abierta && (
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 flex max-w-[calc(100vw-2rem)] items-end gap-2 sm:right-6">
          <div aria-live="polite" className="min-w-0">
            {asomo && ultimo && asomo === ultimo.id && (
              <div className="relative mb-1 max-w-[17rem] animate-aparecer rounded-2xl rounded-br-md bg-white py-2.5 pl-3.5 pr-8 text-left text-sm text-stone-800 shadow-lg ring-1 ring-black/10">
                <button type="button" onClick={abrir} className="block text-left">
                  <span className="block text-xs font-semibold text-stone-500">{ultimo.de === 'jefe' ? 'Catalia' : ultimo.quien}</span>
                  <span className="line-clamp-3">{ultimo.texto}</span>
                </button>
                <button type="button" aria-label="Ocultar el mensaje" onClick={() => { setAsomoCerrado(ultimo.id); setAsomo(null); }} className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-base leading-none text-stone-500 hover:bg-stone-100">×</button>
              </div>
            )}
          </div>
          <button
            ref={botonFlotante}
            type="button"
            onClick={abrir}
            aria-haspopup="dialog"
            aria-expanded={false}
            aria-controls="conversacion-del-equipo"
            className="relative inline-flex h-14 min-w-14 shrink-0 items-center justify-center gap-2 rounded-full bg-stone-900 px-4 sm:pr-5 font-semibold text-white shadow-xl ring-1 ring-black/10 transition hover:bg-stone-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
          >
            <span aria-hidden="true" className="text-xl leading-none">💬</span>
            <span className="sr-only sm:not-sr-only">Habla con Catalia</span>
            {trabajando && <span aria-hidden="true" className="absolute left-2 top-2 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-stone-900 motion-safe:animate-pulse" />}
            {sinLeer > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-400 px-1.5 text-xs font-bold text-stone-950 ring-2 ring-white">
                {sinLeer > 9 ? '9+' : sinLeer}
                <span className="sr-only"> {sinLeer === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}</span>
              </span>
            )}
          </button>
        </div>
      )}
    </>
  );
}

/** Los colores de una paleta en fila, con su nombre para quien no los ve. */
function Muestras({ paleta, nombre }: { paleta: { hex: string; nombre: string }[]; nombre: string }) {
  return (
    <span role="img" aria-label={`${nombre}: ${paleta.map((c) => c.nombre).join(', ')}`} className="flex h-8 overflow-hidden rounded-lg ring-1 ring-black/10">
      {paleta.map((c) => <span key={c.hex + c.nombre} className="flex-1" style={{ background: c.hex }} />)}
    </span>
  );
}
