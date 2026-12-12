import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  buscarProducto,
  fichasVigentes,
  resumirEquipo,
  validarFoto,
  type AccionDelJefe,
  type Ayudante,
  type ContextoDelCambio,
} from '@crearticulo/agents';
import { guardarConversacion, leerConversacion, mensaje, type MensajeDeConversacion, type Tarjeta } from '../conversacion.ts';
import type { EtiquetaDeProducto, NegocioGuardado, ProductoGuardado, ProductoNuevo, Servicio, Situacion } from '../servicio/tipos.ts';
import { Burbuja, Escribiendo } from './Burbujas.tsx';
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
export function ConversacionDelEquipo({ servicio, negocio, situacion, alAgregarProducto, alEditarEtiqueta, alCambiarEstado, alIr }: {
  servicio: Servicio;
  negocio: NegocioGuardado;
  situacion: Situacion;
  alAgregarProducto: (nuevo: ProductoNuevo) => Promise<string | undefined>;
  alEditarEtiqueta: (productoId: string, etiqueta: EtiquetaDeProducto) => Promise<void>;
  alCambiarEstado: (productoId: string, estado: 'activo' | 'retirado') => Promise<void>;
  alIr: (seccion: 'marca' | 'catalogo' | 'imagenes' | 'descargas') => void;
}) {
  const [mensajes, setMensajes] = useState<MensajeDeConversacion[]>(() => {
    const guardados = leerConversacion(negocio.id);
    return guardados.length > 0 ? guardados : [mensaje('jefe', `Tu equipo trabaja en ${negocio.nombre}. Si quieres cambiar algo, escríbemelo aquí: "sube los precios", "agrega un producto", "pon Oferta en…".`)];
  });
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [pensando, setPensando] = useState<string | null>(null);
  const ancho = useEsAncho();
  // Si el negocio nació de la frase al Jefe y el equipo aún trabaja, en una pantalla ancha la conversación empieza abierta para ver qué decide cada uno.
  const [abierta, setAbierta] = useState(() => esAncho()
    && mensajes.some((m) => m.tarjeta?.tipo === 'entendido')
    && !resumirEquipo(situacion.ejecucion, situacion.pasos, { automatico: true }).terminado);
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
        const pase = m.texto.replace(/^Listo\.\s*/, '').replace(/^Le pasó/, 'Se lo paso:').replace('Tu catálogo quedó armado.', '');
        nuevos.push({ ...mensaje('equipo', `${decision} ${pase}`.trim() || 'Armé tu catálogo.', { quien: m.nombre }), id: `equipo:${m.id}:listo` });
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
        ...mensaje('jefe', 'Y esto es para llevártelo:', {
          tarjeta: {
            tipo: 'resultado',
            titulo: 'Tus descargas y tu plan',
            filas: ['Catálogo en PDF y hoja de cálculo', 'Imágenes para Instagram, Facebook y WhatsApp', 'Textos y plan para publicar esta semana'],
            destino: 'descargas',
            boton: 'Descargar todo',
          },
        }),
        id: 'resultado:descargas',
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
      if (nueva.estado === 'fallida') {
        agregar(mensaje('equipo', `No pude crear la imagen de ${nombre}. Prueba de nuevo con otra idea.`, { quien: 'Prepara tus imágenes' }));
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
  async function hacer(accion: AccionDelJefe, fotoAdjunta: File | null): Promise<string> {
    if (accion.tipo === 'responder') return accion.texto;
    if (accion.tipo === 'agregar_producto') {
      const aviso = await alAgregarProducto({
        tipo: accion.tipo_oferta, nombre: accion.nombre, precio: accion.precio, notas_dueno: accion.notas, categoria_id: null,
        ...(fotoAdjunta ? { foto: fotoAdjunta } : {}),
      });
      return `Agregué ${accion.nombre}${accion.precio !== null ? ` a ${accion.precio}` : ''}. Escribo su ficha y preparo su imagen.${fotoAdjunta ? ' Uso la foto que me mandaste.' : ''}${aviso ? ` ${aviso}` : ''}`;
    }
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
    const adjunta = foto;
    agregar(mensaje('persona', dicho, { fotos: adjunta ? 1 : 0 }));
    setTexto('');
    setFoto(null);
    setPensando('Viendo a quién le paso tu pedido…');
    try {
      const { resultado } = await servicio.entenderCambio(negocio.id, dicho, contexto());
      agregar(mensaje('jefe', resultado.mensaje));
      for (const accion of resultado.acciones) {
        if (accion.tipo === 'responder' && resultado.acciones.length === 1 && accion.texto === resultado.mensaje) continue;
        setPensando('Tu equipo está en eso…');
        try {
          const hecho = await hacer(accion, accion.tipo === 'agregar_producto' ? adjunta : null);
          agregar(mensaje(accion.tipo === 'responder' ? 'jefe' : 'equipo', hecho, accion.tipo === 'responder' ? {} : { quien: QUIEN_HACE[accion.tipo] }));
        } catch (error) {
          agregar(mensaje('jefe', `No se pudo: ${(error as Error).message}`));
        }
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

  return (
    <>
      {/* Fondo oscuro solo en el celular, donde la conversación ocupa casi toda la pantalla. */}
      {abierta && !ancho && <div aria-hidden="true" onClick={cerrar} className="fixed inset-0 z-40 animate-desvanecer bg-stone-950/50" />}

      <section
        ref={ventana}
        id="conversacion-del-equipo"
        role="dialog"
        aria-modal={!ancho}
        aria-label="Conversación con tu equipo"
        hidden={!abierta}
        className={`chat-flotante fixed inset-x-0 bottom-0 z-50 ${abierta ? 'flex' : 'hidden'} h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-stone-50 shadow-2xl ring-1 ring-black/10 lg:inset-x-auto lg:bottom-4 lg:right-4 lg:top-4 lg:h-auto lg:w-[26rem] lg:rounded-3xl`}
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-stone-300 lg:hidden" />
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">J</span>
            <span className="min-w-0">
              <span className="block font-semibold">Habla con tu equipo</span>
              <span className="block truncate text-sm text-stone-600">{estado}</span>
            </span>
          </span>
          <button type="button" onClick={cerrar} aria-label="Cerrar la conversación" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-stone-600 transition hover:bg-stone-100 hover:text-stone-900">×</button>
        </header>
        <ul ref={lista} aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4">
          {mensajes.map((m) => <Burbuja key={m.id} m={m} alIr={irDesdeTarjeta} />)}
          {pensando && <Escribiendo texto={pensando} />}
          {!pensando && trabajando && situacion.ejecucion && <Escribiendo texto={equipo.miembros.find((m) => m.estado === 'trabajando')?.texto ?? 'Tu equipo está trabajando…'} />}
        </ul>
        <form onSubmit={enviar} className="flex shrink-0 items-end gap-2 border-t border-stone-200 bg-white px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          <label className={`inline-flex h-11 shrink-0 cursor-pointer items-center rounded-xl px-3 text-sm ring-1 transition focus-within:ring-2 focus-within:ring-stone-900 ${foto ? 'bg-amber-50 ring-amber-300' : 'bg-white ring-black/15 hover:ring-stone-400'}`} title="Adjuntar la foto de un producto nuevo">
            <span aria-hidden="true">📷</span>
            <span className="sr-only">Adjuntar la foto de un producto nuevo</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/heic,image/heif"
              className="sr-only"
              onChange={(e) => {
                const archivo = e.target.files?.[0] ?? null;
                e.target.value = '';
                if (archivo && validarFoto(archivo)) return agregar(mensaje('jefe', validarFoto(archivo)!));
                setFoto(archivo);
              }}
            />
          </label>
          <label htmlFor="pedido-al-jefe" className="sr-only">Pide un cambio a tu equipo</label>
          <input
            id="pedido-al-jefe"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={foto ? `Foto: ${foto.name}. ¿Qué producto es y a cuánto?` : 'Ej.: sube los alfajores a 3'}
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
                  <span className="block text-xs font-semibold text-stone-500">{ultimo.de === 'jefe' ? 'Jefe de equipo' : ultimo.quien}</span>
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
            <span className="sr-only sm:not-sr-only">Habla con tu equipo</span>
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
