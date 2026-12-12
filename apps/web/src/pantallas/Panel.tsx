import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ETAPAS, presentacionDe, resumirAvance, type Marca } from '@crearticulo/agents';
import { ConversacionDelEquipo } from '../componentes/ConversacionDelEquipo.tsx';
import { guardarGuia, leerGuia, type GuiaDeCatalia } from '../conversacion.ts';
import { Equipo } from '../componentes/Equipo.tsx';
import { guardarRevisarCadaPaso, revisaCadaPaso } from '../preferencias.ts';
import { accionAutomatica } from '../servicio/avanceAutomatico.ts';
import { fondoDePanel, urlDeTipografias, variablesDeMarca } from '@crearticulo/templates';
import { estadoDeFase, FASES, seccionActual, type Seccion } from '../componentes/Avance.tsx';
import { Costos } from '../componentes/Costos.tsx';
import { MaquetaDelPanel } from '../componentes/MaquetaDelPanel.tsx';
import { idDePanel, idDePestana, Pestanas, type Pestana } from '../componentes/Pestanas.tsx';
import { Aviso, Boton, Girando } from '../componentes/ui.tsx';
import { useTipografias } from '../plantillas/Marca.tsx';
import { CabeceraDeMarca, FranjaDePaleta } from '../plantillas/Fichas.tsx';
import { conFotosDeLaMarca, SITUACION_VACIA, type EtiquetaDeProducto, type NegocioGuardado, type ProductoGuardado, type ProductoNuevo, type Servicio, type Situacion } from '../servicio/tipos.ts';
import { Catalogo } from './Catalogo.tsx';
import { Imagenes } from './Imagenes.tsx';
import { VistaMarca } from './VistaMarca.tsx';

// Las descargas (HU10) cargan pdf-lib: se traen solo al llegar a esa etapa.
const traerDescargas = () => import('./Descargas.tsx');
const Descargas = lazy(traerDescargas);

/** Lo más que la maqueta espera a las tipografías y a las descargas antes de mostrar el panel igual. */
const ESPERA_MAXIMA_DE_LA_MAQUETA_MS = 2500;

/** Las letras de la marca, ya descargadas, para que los títulos no cambien de forma después de mostrarse. */
async function tipografiasListas(marca: Marca): Promise<void> {
  const url = urlDeTipografias(marca);
  let enlace = document.querySelector<HTMLLinkElement>(`link[href="${url}"]`);
  if (!enlace) {
    enlace = document.createElement('link');
    enlace.rel = 'stylesheet';
    enlace.href = url;
    document.head.appendChild(enlace);
  }
  if (!enlace.sheet) {
    const hoja = enlace;
    await new Promise<void>((listo) => {
      hoja.addEventListener('load', () => listo(), { once: true });
      hoja.addEventListener('error', () => listo(), { once: true });
    });
  }
  if (!document.fonts) return;
  await Promise.all(
    [marca.tipografias.titulos, marca.tipografias.cuerpo].map((familia) => document.fonts.load(`700 1em "${familia}"`).catch(() => undefined)),
  );
}

/**
 * Lo que la primera vista necesita para verse de una vez: las letras de la
 * marca y, si el catálogo ya está terminado, la parte de las descargas. Si
 * algo tarda demasiado, el panel se muestra igual.
 */
async function primeraVistaLista(marca: Marca | null, terminado: boolean): Promise<void> {
  const tareas: Promise<unknown>[] = [];
  if (marca) tareas.push(tipografiasListas(marca));
  if (terminado) tareas.push(traerDescargas());
  await Promise.race([
    Promise.allSettled(tareas),
    new Promise((listo) => setTimeout(listo, ESPERA_MAXIMA_DE_LA_MAQUETA_MS)),
  ]);
}

/** Si un paso sigue en cola este tiempo, se pide relanzarlo (por ejemplo, tras un corte). */
const ESPERA_ANTES_DE_REANUDAR_MS = 90_000;

/** Antes de que exista una marca, el panel usa el mismo diseño en tonos neutros. */
const VARIABLES_NEUTRAS = {
  '--color-primario': '#1C1917',
  '--color-sobre-primario': '#FFFFFF',
  '--color-acento': '#E7E5E4',
  '--color-sobre-acento': '#1C1917',
  '--color-secundario': '#E7E5E4',
  '--color-sobre-secundario': '#1C1917',
  '--color-fondo': '#FFFFFF',
  '--color-texto': '#1C1917',
  '--color-primario-legible': '#1C1917',
} as const;

/** La marca que viste el panel: la aprobada o, mientras tanto, la última propuesta. */
function marcaDelPanel(marcas: Marca[]): Marca | null {
  return marcas.find((m) => m.estado === 'aprobada')
    ?? [...marcas].filter((m) => m.estado === 'propuesta').sort((a, b) => b.version - a.version)[0]
    ?? null;
}

/** La hoja de identidad de la marca aprobada: paleta, tipografías y tono, siempre a la vista. */
function HojaDeMarca({ marca }: { marca: Marca }) {
  return (
    <section aria-label="Tu marca" className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/10">
      <FranjaDePaleta marca={marca} alto="h-2" />
      <div className="grid gap-6 p-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-3">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-stone-500">Tu identidad de marca</p>
          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">Tu marca quedó aprobada</h2>
          <p className="text-stone-700">{marca.estilo.charAt(0).toUpperCase() + marca.estilo.slice(1)}.</p>
          <blockquote className="border-l-4 pl-4 text-stone-700 italic" style={{ borderColor: 'var(--color-acento)' }}>
            {marca.tono_voz}
          </blockquote>
        </div>
        <div className="flex items-end gap-4 md:flex-col md:items-end">
          <span aria-hidden="true" className="text-7xl font-bold leading-none sm:text-8xl" style={{ fontFamily: 'var(--fuente-titulos)', color: 'var(--color-primario-legible)' }}>Aa</span>
          <p className="text-xs text-stone-600 md:text-right">Así se ven las letras de tu marca</p>
        </div>
      </div>
      <ul aria-label="Paleta de tu marca" className="grid grid-cols-3 border-t border-black/5 sm:grid-cols-6">
        {marca.paleta.map((color) => (
          <li key={`${color.rol}-${color.hex}`} className="text-xs">
            <div title={color.hex} className="h-14" style={{ background: color.hex }} />
            <div className="px-3 py-2">
              <p className="truncate font-semibold text-stone-800">{color.nombre}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Lo que ve el dueño después de cargar su negocio: el avance en vivo, su marca y su catálogo. */
export function Panel({ servicio, negocio: guardado }: { servicio: Servicio; negocio: NegocioGuardado }) {
  const [situacion, setSituacion] = useState<Situacion>(SITUACION_VACIA);
  // El dueño puede subir su logo desde la cabecera si no lo subió al iniciar.
  const [logoUrl, setLogoUrl] = useState(guardado.logo_url ?? null);
  // US-CRE-15: el dueño corrige su WhatsApp y sus redes desde las descargas.
  const [redes, setRedes] = useState(guardado.redes ?? null);
  // US-CRE-21: donde el dueño aprobó una foto de la marca, se diseña y se exporta con ella.
  // US-CRE-17: los productos que el dueño quitó del catálogo después de armarlo.
  const [retirados, setRetirados] = useState(() => new Set((guardado.retirados ?? []).map((p) => p.id)));
  // El orden y las etiquetas (precio e insignia) que el dueño cambia en el catálogo.
  const [orden, setOrden] = useState<string[] | null>(null);
  const [etiquetas, setEtiquetas] = useState<Record<string, EtiquetaDeProducto>>({});
  // Los productos que el dueño registró desde el catálogo en esta visita.
  const [agregados, setAgregados] = useState<ProductoGuardado[]>([]);
  const negocio = useMemo(() => {
    const posicion = new Map((orden ?? []).map((id, i) => [id, i]));
    const conocidos = [...guardado.productos, ...(guardado.retirados ?? [])];
    const todos = [...conocidos, ...agregados.filter((a) => !conocidos.some((p) => p.id === a.id))]
      .map((p, i) => ({ p: etiquetas[p.id] ? { ...p, ...etiquetas[p.id] } : p, i }))
      .sort((x, y) => (posicion.get(x.p.id) ?? 1000 + x.i) - (posicion.get(y.p.id) ?? 1000 + y.i))
      .map(({ p }) => p);
    const activos = { ...guardado, productos: todos.filter((p) => !retirados.has(p.id)) };
    return { ...conFotosDeLaMarca(activos, situacion), retirados: todos.filter((p) => retirados.has(p.id)), logo_url: logoUrl, redes };
  }, [guardado, situacion, logoUrl, redes, retirados, orden, etiquetas, agregados]);
  async function cambiarEstadoDeProducto(productoId: string, estado: 'activo' | 'retirado') {
    await servicio.cambiarEstadoDeProducto(negocio.id, productoId, estado);
    setRetirados((antes) => {
      const despues = new Set(antes);
      if (estado === 'retirado') despues.add(productoId);
      else despues.delete(productoId);
      return despues;
    });
  }
  async function agregarProducto(nuevo: ProductoNuevo) {
    const { aviso, ...producto } = await servicio.agregarProducto(negocio.id, nuevo);
    setAgregados((antes) => [...antes, producto]);
    // Un orden guardado antes no lo conoce: va al final.
    setOrden((antes) => (antes ? [...antes, producto.id] : antes));
    return aviso;
  }
  async function agregarProductos(nuevos: ProductoNuevo[]) {
    const resultados = await servicio.agregarProductos(negocio.id, nuevos);
    const guardados = resultados.flatMap((r) => (r.producto ? [(({ aviso: _aviso, ...producto }) => producto)(r.producto)] : []));
    if (guardados.length > 0) {
      setAgregados((antes) => [...antes, ...guardados]);
      setOrden((antes) => (antes ? [...antes, ...guardados.map((p) => p.id)] : antes));
    }
    return resultados;
  }
  async function ordenarProductos(ids: string[]) {
    await servicio.ordenarProductos(negocio.id, ids);
    setOrden(ids);
  }
  async function editarEtiqueta(productoId: string, etiqueta: EtiquetaDeProducto) {
    await servicio.editarEtiqueta(negocio.id, productoId, etiqueta);
    setEtiquetas((antes) => ({ ...antes, [productoId]: etiqueta }));
  }
  // Hasta tener la primera situación (y las letras de la marca), se ve la maqueta: nunca un panel neutro que luego cambia de colores.
  const [recibida, setRecibida] = useState(false);
  const [lista, setLista] = useState(false);
  const primera = useRef<Situacion | null>(null);
  useEffect(() => servicio.observar(negocio.id, (s) => {
    primera.current ??= s;
    setSituacion(s);
    setRecibida(true);
  }), [servicio, negocio.id]);
  // Se prepara una sola vez, con la primera situación: los avances que llegan mientras tanto no reinician la espera.
  useEffect(() => {
    const inicial = primera.current;
    if (!recibida || !inicial) return;
    let vigente = true;
    const terminada = inicial.ejecucion?.etapa === 'terminada' && inicial.ejecucion.estado === 'completada';
    void primeraVistaLista(marcaDelPanel(inicial.marcas), terminada).then(() => {
      if (vigente) setLista(true);
    });
    return () => {
      vigente = false;
    };
  }, [recibida]);

  // Un paso que quedó en cola mucho tiempo se vuelve a lanzar, una vez por carga de la página.
  const reanudado = useRef(false);
  useEffect(() => {
    // En la revisión de imágenes la ejecución espera al dueño, pero una pieza que pidió rehacer puede quedar en cola.
    const puedeTenerCola = situacion.ejecucion?.estado === 'activa' || situacion.ejecucion?.etapa === 'revision_imagenes';
    if (reanudado.current || !puedeTenerCola) return;
    const viejo = situacion.pasos.some((p) => p.estado === 'en_cola' && Date.now() - Date.parse(p.created_at) > ESPERA_ANTES_DE_REANUDAR_MS);
    if (!viejo) return;
    reanudado.current = true;
    void servicio.reanudar(negocio.id).catch(() => undefined);
  }, [servicio, negocio.id, situacion]);

  // Un negocio que nació de la conversación con Catalia: la persona elige fotos y paleta antes de que el equipo siga solo.
  const [guia, setGuia] = useState<GuiaDeCatalia | null>(() => leerGuia(guardado.id));
  const cambiarGuia = (nueva: GuiaDeCatalia) => {
    guardarGuia(guardado.id, nueva);
    setGuia(nueva);
  };
  // La paleta que la persona está probando en la conversación: se ve en todo el panel antes de confirmarla.
  const [paletaDePrueba, setPaletaDePrueba] = useState<Marca['paleta'] | null>(null);

  // El equipo sigue solo salvo que el dueño pida revisar cada paso.
  const [automatico, setAutomatico] = useState(() => !revisaCadaPaso());
  const [errorAutomatico, setErrorAutomatico] = useState<string | null>(null);
  const hechas = useRef(new Set<string>());
  useEffect(() => {
    if (!automatico || errorAutomatico) return;
    const accion = accionAutomatica(situacion);
    if (!accion || hechas.current.has(accion.clave)) return;
    // Con Catalia, la marca la aprueba Catalia cuando la persona elige su paleta en la conversación
    // (si el panel también la aprobara, la segunda aprobación fallaría y detendría al equipo).
    if (accion.tipo === 'aprobar_marca' && guia) return;
    hechas.current.add(accion.clave);
    const seguir = async () => {
      if (accion.tipo === 'aprobar_marca') await servicio.aprobarMarca(negocio.id, accion.marcaId);
      else if (accion.tipo === 'fichas_revisadas') await servicio.fichasRevisadas(negocio.id);
      else {
        await servicio.aprobarTodasLasPiezas(negocio.id);
        await servicio.imagenesRevisadas(negocio.id);
      }
    };
    seguir().catch((e: Error) => {
      hechas.current.delete(accion.clave);
      setErrorAutomatico(e.message);
    });
  }, [automatico, errorAutomatico, servicio, negocio.id, situacion, guia]);
  function cambiarModo(revisar: boolean) {
    guardarRevisarCadaPaso(revisar);
    setAutomatico(!revisar);
    setErrorAutomatico(null);
    if (revisar) setCambiarAbierto(true);
  }

  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  const etapa = situacion.ejecucion?.etapa;
  const conCatalogo = etapa !== undefined && ETAPAS.indexOf(etapa) >= ETAPAS.indexOf('estructura');
  const conImagenes = etapa !== undefined && ETAPAS.indexOf(etapa) >= ETAPAS.indexOf('imagenes');
  const conDescargas = etapa !== undefined && ETAPAS.indexOf(etapa) >= ETAPAS.indexOf('exportacion');
  const conCostos = situacion.pasos.length > 0;

  // Pestañas: se abre sola la fase en curso; si el dueño elige otra, la ve hasta que la fase cambie.
  const enCurso = seccionActual(situacion);
  const [elegida, setElegida] = useState<Seccion | null>(null);
  // "Cambiar algo" queda plegado mientras el equipo sigue solo; quien revisa cada paso lo ve abierto.
  const [cambiarAbierto, setCambiarAbierto] = useState(() => revisaCadaPaso());
  const faseAnterior = useRef(enCurso);
  useEffect(() => {
    if (faseAnterior.current === enCurso) return;
    faseAnterior.current = enCurso;
    setElegida(null);
  }, [enCurso]);
  // Los enlaces al catálogo o a una ficha (como los de la revisión antes de compartir) abren la pestaña del catálogo.
  useEffect(() => {
    const alCambiarDireccion = () => {
      const destino = window.location.hash;
      if (destino === '#catalogo' || destino.startsWith('#ficha-') || destino === '#edicion-por-capas') setCambiarAbierto(true);
      if (destino === '#catalogo' || destino.startsWith('#ficha-')) setElegida('catalogo');
      if (destino === '#catalogo') history.replaceState(null, '', window.location.pathname + window.location.search);
      // Descargas lleva a la edición por capas, que está en Imágenes.
      if (destino === '#edicion-por-capas') {
        setElegida('imagenes');
        history.replaceState(null, '', window.location.pathname + window.location.search);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const editor = document.getElementById('edicion-por-capas');
          // Si el editor muestra el perfil, pasa al flyer, que es el que se edita por capas.
          const flyer = editor?.querySelector<HTMLButtonElement>('[role="radio"][data-uso="flyer"]');
          if (flyer && editor?.querySelector('[role="radio"][data-uso="perfil"][aria-checked="true"]')) flyer.click();
          editor?.scrollIntoView({ block: 'start' });
          editor?.focus({ preventScroll: true });
        }));
      }
    };
    window.addEventListener('hashchange', alCambiarDireccion);
    return () => window.removeEventListener('hashchange', alCambiarDireccion);
  }, []);
  const resumen = resumirAvance(situacion.ejecucion, situacion.pasos);
  const disponible: Record<Seccion, boolean> = {
    marca: situacion.marcas.length > 0,
    catalogo: conCatalogo,
    imagenes: conImagenes,
    descargas: conDescargas,
    costos: conCostos,
  };
  const pestanas: Pestana[] = [
    ...FASES.map((fase, i) => {
      const estado = estadoDeFase(situacion, fase);
      return {
        seccion: fase.seccion,
        nombre: fase.nombre,
        numero: i + 1,
        estado,
        disponible: disponible[fase.seccion],
        teToca: estado === 'actual' && resumen.esperaAlDueno && !automatico,
        fallo: estado === 'actual' && situacion.ejecucion?.estado === 'fallida',
      };
    }),
    { seccion: 'costos' as const, nombre: 'Costos', disponible: conCostos },
  ];
  const pedida = elegida ?? enCurso;
  // Los costos se ven solo si el dueño los pide: mientras se crea la marca, no se abren solos.
  const visible: Seccion = disponible[pedida] ? pedida : (pestanas.find((p) => p.disponible && p.seccion !== 'costos')?.seccion ?? 'marca');
  const hayPestanas = pestanas.some((p) => p.disponible);
  const elegir = (seccion: Seccion) => {
    setElegida(seccion);
    setCambiarAbierto(true);
  };
  // "Editar ficha" en el catálogo lleva al editor de Imágenes, en "Ficha del catálogo", con el formulario debajo de la ficha.
  const [pedidoDeFicha, setPedidoDeFicha] = useState<{ productoId: string; vez: number } | null>(null);
  const editarFichaEnEditor = (productoId: string) => {
    elegir('imagenes');
    setPedidoDeFicha((anterior) => ({ productoId, vez: (anterior?.vez ?? 0) + 1 }));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById('edicion-por-capas')?.scrollIntoView({ block: 'start' });
    }));
  };
  const terminado = situacion.ejecucion?.etapa === 'terminada' && situacion.ejecucion.estado === 'completada';
  const panel = (seccion: Seccion) => ({
    role: 'tabpanel',
    id: idDePanel(seccion),
    'aria-labelledby': idDePestana(seccion),
    hidden: visible !== seccion,
    tabIndex: 0,
    className: 'outline-none',
  });

  // La identidad de la marca viste todo el panel: colores, tipografías y, si es claro, su fondo.
  const marcaGuardada = marcaDelPanel(situacion.marcas);
  const marca = marcaGuardada && paletaDePrueba ? { ...marcaGuardada, paleta: paletaDePrueba } : marcaGuardada;
  useTipografias(marca);
  const variables = (marca ? variablesDeMarca(marca) : VARIABLES_NEUTRAS) as CSSProperties;
  const fondo = marca ? fondoDePanel(marca) : null;

  if (!lista) return <MaquetaDelPanel />;

  return (
    <div className="marca-panel min-h-screen animate-desvanecer pb-28" style={{ ...variables, background: fondo ?? '#FAFAF9' }}>
      <CabeceraDeMarca
        nombre={negocio.nombre}
        logoUrl={negocio.logo_url}
        alSubirLogo={async (logo) => setLogoUrl(await servicio.subirLogo(negocio.id, logo))}
        rubro={negocio.rubro}
        frase={negocio.frase}
        marca={marca}
        estilo={marca ? presentacionDe(marca, negocio.rubro).estilo : undefined}
      />

      <div className="w-full space-y-5 pt-5 px-3 sm:space-y-8 sm:px-6 sm:pt-6 lg:px-10 2xl:px-14">
        {errorAutomatico && (
          <Aviso tono="error" titulo="Tu equipo se detuvo">
            <p>{errorAutomatico}</p>
            <Boton tamano="sm" className="mt-2" onClick={() => setErrorAutomatico(null)}>Seguir</Boton>
          </Aviso>
        )}

        <ConversacionDelEquipo servicio={servicio} negocio={negocio} situacion={situacion} alAgregarProductos={agregarProductos} alEditarEtiqueta={editarEtiqueta} alCambiarEstado={cambiarEstadoDeProducto} alIr={elegir} guia={guia} alCambiarGuia={cambiarGuia} alProbarPaleta={setPaletaDePrueba} alEditarFicha={conImagenes ? editarFichaEnEditor : null} />

        <Equipo
          situacion={situacion}
          automatico={automatico}
          seccionVisible={cambiarAbierto ? visible : null}
          alReintentar={() => void servicio.reintentar(negocio.id)}
          alIr={elegir}
        />

        {terminado && (
          // El resultado va primero: lo que el dueño se lleva, listo para mandar a su primer cliente.
          <div className="animate-revelar">
          <Suspense fallback={<p className="flex items-center gap-2 rounded-2xl bg-white p-4 text-stone-600 ring-1 ring-black/10"><Girando /> Preparando tu catálogo…</p>}>
            <Descargas
              vista="entrega"
              servicio={servicio}
              negocio={negocio}
              situacion={situacion}
              alGuardarRedes={async (r) => setRedes(await servicio.guardarRedes(negocio.id, r))}
              alAgregarProducto={agregarProducto}
              alEditarEtiqueta={editarEtiqueta}
            />
          </Suspense>
          </div>
        )}

        {terminado && conCatalogo && (
          // Debajo de lo que se lleva, el catálogo armado, para revisarlo o cambiar algo.
          <div id="catalogo-terminado" className="animate-revelar scroll-mt-4">
            <Catalogo servicio={servicio} negocio={negocio} situacion={situacion} alCambiarEstado={cambiarEstadoDeProducto} alOrdenar={ordenarProductos} alEditarEtiqueta={editarEtiqueta} alAgregarProducto={agregarProducto} alEditarFichaEnEditor={conImagenes ? editarFichaEnEditor : undefined} />
          </div>
        )}

        <details
          className="group space-y-4"
          open={cambiarAbierto}
          onToggle={(e) => { if (e.target === e.currentTarget) setCambiarAbierto(e.currentTarget.open); }}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-black/10 sm:px-5">
            <span>
              <span className="block text-lg font-semibold">Ver o cambiar el detalle</span>
              <span className="block text-sm text-stone-600">Tu marca, tus fichas, tus imágenes, todas las descargas y lo que costó.</span>
            </span>
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-stone-500 transition-transform duration-200 ease-salida group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"><path d="M5 7.5l5 5 5-5" /></svg>
          </summary>

          <div className="mt-4 space-y-5 sm:space-y-8">
          <label className="flex items-start gap-3 rounded-2xl bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-black/10">
            <input type="checkbox" className="mt-0.5 h-5 w-5" checked={!automatico} onChange={(e) => cambiarModo(e.target.checked)} />
            <span>
              <span className="block font-semibold">Quiero revisar cada paso antes de que el equipo siga</span>
              <span className="block text-stone-600">Si no lo marcas, tu equipo termina todo solo y tú cambias lo que quieras después.</span>
            </span>
          </label>

        {hayPestanas && <Pestanas pestanas={pestanas} visible={visible} alElegir={elegir} />}

        {disponible.marca && (
          <div {...panel('marca')}>
            {aprobada && etapa !== 'aprobacion_marca' && etapa !== 'marca' ? (
              <HojaDeMarca marca={aprobada} />
            ) : (
              <VistaMarca servicio={servicio} negocio={negocio} situacion={situacion} />
            )}
          </div>
        )}

        {conCatalogo && (
          <div {...panel('catalogo')} className="space-y-4 outline-none">
            {aprobada && (etapa === 'estructura' || etapa === 'fichas') && situacion.ejecucion?.estado === 'activa' && agregados.length === 0 && (
              <p role="status" className="flex animate-aparecer flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-950 ring-1 ring-emerald-200">
                <span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[0.7rem] text-white">✓</span>
                <span className="font-semibold">Tu marca quedó aprobada.</span>
                <span>Ahora ordenamos tus productos en secciones y escribimos sus fichas.</span>
              </p>
            )}
            {terminado ? (
              // El catálogo ya se ve arriba, debajo del equipo: aquí no se repite.
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-black/10">
                <p className="text-sm text-stone-700">Tu catálogo está arriba, debajo de tus descargas. Ahí puedes ordenarlo, editar etiquetas y agregar productos.</p>
                <Boton
                  tamano="sm"
                  variante="secundario"
                  onClick={() => document.getElementById('catalogo-terminado')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}
                >
                  Ver mi catálogo
                </Boton>
              </div>
            ) : (
              <Catalogo servicio={servicio} negocio={negocio} situacion={situacion} alCambiarEstado={cambiarEstadoDeProducto} alOrdenar={ordenarProductos} alEditarEtiqueta={editarEtiqueta} alAgregarProducto={agregarProducto} alEditarFichaEnEditor={conImagenes ? editarFichaEnEditor : undefined} />
            )}
          </div>
        )}

        {conImagenes && (
          <div {...panel('imagenes')}>
            <Imagenes servicio={servicio} negocio={negocio} situacion={situacion} alEditarEtiqueta={editarEtiqueta} pedidoDeFicha={pedidoDeFicha} />
          </div>
        )}

        {conDescargas && (
          <div {...panel('descargas')}>
            <Suspense fallback={<p className="flex items-center gap-2 rounded-2xl bg-white p-4 text-stone-600 ring-1 ring-black/10"><Girando /> Preparando tus descargas…</p>}>
              <Descargas
                servicio={servicio}
                negocio={negocio}
                situacion={situacion}
                alGuardarRedes={async (r) => setRedes(await servicio.guardarRedes(negocio.id, r))}
              />
            </Suspense>
          </div>
        )}

        {conCostos && (
          <div {...panel('costos')}>
            <Costos servicio={servicio} negocioId={negocio.id} pasosListos={situacion.pasos.filter((p) => p.estado === 'listo').length} />
          </div>
        )}
          </div>
        </details>
      </div>
    </div>
  );
}
