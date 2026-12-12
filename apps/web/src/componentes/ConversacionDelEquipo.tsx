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

function irA(destino: NonNullable<Tarjeta['destino']>, alIr: (seccion: 'marca' | 'catalogo' | 'imagenes' | 'descargas') => void) {
  const suave = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const terminado = document.getElementById('catalogo-terminado');
  if (destino === 'catalogo' && terminado) return terminado.scrollIntoView({ behavior: suave, block: 'start' });
  if (destino === 'descargas' && terminado?.nextElementSibling) return terminado.nextElementSibling.scrollIntoView({ behavior: suave, block: 'start' });
  alIr(destino);
}

/**
 * La conversación con el Jefe de equipo, arriba del panel. Cuenta lo que
 * cada agente decide y le pasa al siguiente, entrega los resultados como
 * tarjetas y recibe pedidos de cambio en palabras, que el Jefe reparte al
 * agente que toca. Las pantallas de abajo siguen para ver y ajustar a mano.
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
  const [abierta, setAbierta] = useState(true);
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

  return (
    <section aria-label="Conversación con tu equipo" className="overflow-hidden rounded-2xl bg-stone-50 shadow-sm ring-1 ring-black/10">
      <button type="button" onClick={() => setAbierta((a) => !a)} aria-expanded={abierta} className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left sm:px-5">
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">J</span>
          <span>
            <span className="block font-semibold">Habla con tu equipo</span>
            <span className="block text-sm text-stone-600">{trabajando ? 'Trabajando solos en tu negocio. Pide cambios cuando quieras.' : equipo.terminado ? 'Todo listo. Pide cambios en tus palabras.' : 'Algo se detuvo; mira tu equipo abajo.'}</span>
          </span>
        </span>
        <span aria-hidden="true" className={`text-xl text-stone-500 transition-transform ${abierta ? 'rotate-180' : ''}`}>⌄</span>
      </button>
      {abierta && (
        <>
          <ul ref={lista} aria-live="polite" className="max-h-[26rem] space-y-3 overflow-y-auto px-3 py-4 sm:px-5">
            {mensajes.map((m) => <Burbuja key={m.id} m={m} alIr={(d) => irA(d, alIr)} />)}
            {pensando && <Escribiendo texto={pensando} />}
            {!pensando && trabajando && situacion.ejecucion && <Escribiendo texto={equipo.miembros.find((m) => m.estado === 'trabajando')?.texto ?? 'Tu equipo está trabajando…'} />}
          </ul>
          <form onSubmit={enviar} className="flex items-end gap-2 border-t border-stone-200 bg-white px-3 py-3 sm:px-5">
            <label className={`inline-flex h-11 shrink-0 cursor-pointer items-center rounded-xl px-3 text-sm ring-1 transition ${foto ? 'bg-amber-50 ring-amber-300' : 'bg-white ring-black/15 hover:ring-stone-400'}`} title="Adjuntar la foto de un producto nuevo">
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
              placeholder={foto ? `Foto: ${foto.name}. ¿Qué producto es y a cuánto?` : 'Ej.: sube los alfajores a 3 y agrega brownie a 6'}
              className="h-11 min-w-0 flex-1 rounded-xl border-0 bg-stone-50 px-3.5 text-base ring-1 ring-black/15 focus:ring-2 focus:ring-stone-900"
            />
            <Boton type="submit" className="h-11 shrink-0" disabled={texto.trim().length < 2 || pensando !== null} cargando={pensando !== null}>Enviar</Boton>
          </form>
        </>
      )}
    </section>
  );
}
