import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { NIVEL_POR_DEFECTO, type DisponibilidadDeNiveles, type EstiloCreativo, type NivelDeDetalle } from '@crearticulo/agents';
import { mismaPosicionDeRecorte, type Marca, type Presentacion, type Recorte } from '@crearticulo/agents';
import { consultaDeFotos, ETAPAS, FichaContenido, fichasEditables, motivoDeEspera, piezasPorDecidir, presentacionDe, textoDePreferenciasUsadas, type DecisionDePieza, type Ficha } from '@crearticulo/agents';
import { FichaEnElEditor, contenidoDeFicha } from './FichaEnElEditor.tsx';
import { nombreCompleto } from './Catalogo.tsx';
import { ConMarca } from '../plantillas/Marca.tsx';
import { FotoDeFicha } from '../plantillas/Fichas.tsx';
import { ContenidoDelMosaico, ESQUINAS_DEL_MOSAICO } from '../plantillas/Mosaico.tsx';
import { CampoDeCapa, CapasDeLaPresentacion } from '../componentes/Capas.tsx';
import { leerPrecio } from '../borrador.ts';
import { formatearPrecio } from '@crearticulo/templates';
import { LARGO_DE_INSIGNIA, type CambioDeRecorte, type EscenaConUrl, type EtiquetaDeProducto, type NegocioGuardado, type PiezaGuardada, type ProductoGuardado, type Servicio, type Situacion } from '../servicio/tipos.ts';
import { RecorteDePieza, type VistaDeRecorte } from '../componentes/RecorteDePieza.tsx';
import { EscenasDePieza } from '../componentes/EscenasDePieza.tsx';
import { AdjuntarImagen } from '../componentes/AdjuntarImagen.tsx';
import { useModelosDisponibles } from '../componentes/NivelDeDetalle.tsx';
import { Aviso, BarraDeAvance, Boton, Insignia } from '../componentes/ui.tsx';
import { BarraDeHistorial } from '../componentes/BarraDeHistorial.tsx';
import { anotar, deshacer, historialVacio, rehacer, useAtajosDeHistorial, type Historial } from '../componentes/historial.ts';
import type { MetodoDeRecorte } from '../recorte/recortar.ts';
import { EditorDeFlyer, type ProductoDelFlyer } from '../flyer/EditorDeFlyer.tsx';
import { DETALLE_DE_USO, MEDIDA_DE_FLYER, NOMBRE_DE_USO, USOS, type Uso } from '../flyer/diseno.ts';
import { nombreDeArchivo } from '@crearticulo/templates/descargas';

/** Baja el archivo en este navegador. */
function bajar(blob: Blob, archivo: string) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const ORIGEN: Record<string, string> = {
  agente: 'Imagen de tu equipo',
  original: 'Tu foto original',
  respaldo: 'Tu foto original',
  sin_foto: 'Sin foto',
};

type Herramienta = 'fondo' | 'foto' | 'escenas';

const NOMBRE_DE_HERRAMIENTA: Record<Herramienta, string> = { fondo: 'Fondo', foto: 'Foto', escenas: 'Escenas con IA' };
const AYUDA_DE_HERRAMIENTA: Record<Herramienta, string | null> = {
  fondo: 'Recorta tu producto y ponlo sobre un fondo con tus colores. Es gratis y se hace en tu navegador.',
  foto: null,
  escenas: 'Tu producto en un ambiente de tu marca, creado con IA a partir de su foto.',
};
const ICONO_DE_HERRAMIENTA: Record<Herramienta, string> = { fondo: '◧', foto: '＋', escenas: '✦' };

type EstadoDePieza = { texto: string; tono: 'neutro' | 'exito' | 'atencion' };

function estadoDePieza(pieza: PiezaGuardada | null, rehaciendo: boolean): EstadoDePieza {
  if (!pieza || rehaciendo) return { texto: pieza ? 'Preparando otra versión' : 'Preparando', tono: 'neutro' };
  if (pieza.aprobada === true) return { texto: 'Aprobada', tono: 'exito' };
  if (pieza.aprobada === false) return { texto: 'Pediste otra', tono: 'neutro' };
  return { texto: 'Por revisar', tono: 'atencion' };
}

const PUNTO_DE_ESTADO: Record<EstadoDePieza['tono'], string> = {
  exito: 'bg-emerald-500',
  atencion: 'bg-amber-400',
  neutro: 'bg-stone-300',
};

/** La miniatura de un producto en la tira: la escena, el recorte o la foto, o su inicial. */
function Miniatura({ pieza, producto }: { pieza: PiezaGuardada | null; producto: ProductoGuardado }) {
  const sinFoto = !pieza || pieza.composicion.origen === 'sin_foto';
  const url = pieza?.composicion.escena && pieza.escena_url ? pieza.escena_url : sinFoto ? null : producto.foto_url;
  if (url) return <img src={url} alt="" className="h-full w-full object-cover" />;
  return (
    <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-lg font-semibold" style={{ background: 'var(--color-acento)', color: 'var(--color-sobre-acento)', fontFamily: 'var(--fuente-titulos)' }}>
      {producto.nombre.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * La tira de productos, como las páginas de un editor de imágenes: en el
 * celular corre de lado arriba del lienzo, y en pantallas anchas queda a la
 * izquierda. Cada uno muestra si falta revisarlo.
 */
function TiraDeProductos({ productos, elegido, alElegir, piezaDe, rehaciendo }: {
  productos: ProductoGuardado[];
  elegido: string;
  alElegir: (id: string) => void;
  piezaDe: (id: string) => PiezaGuardada | null;
  rehaciendo: (id: string) => boolean;
}) {
  return (
    <nav aria-label="Tus productos" className="min-w-0 xl:sticky xl:top-32 xl:self-start">
      <p className="mb-2 hidden px-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 xl:block">Productos</p>
      <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0">
        {productos.map((producto) => {
          const pieza = piezaDe(producto.id);
          const estado = estadoDePieza(pieza, rehaciendo(producto.id));
          const activo = producto.id === elegido;
          return (
            <li key={producto.id} className="shrink-0 snap-start xl:shrink">
              <button
                type="button"
                aria-current={activo ? 'true' : undefined}
                onClick={() => alElegir(producto.id)}
                className={`flex w-44 min-h-14 items-center gap-2.5 rounded-xl p-1.5 pr-2.5 text-left ring-1 transition xl:w-full ${activo ? 'bg-stone-900 text-white ring-stone-900 shadow-md' : 'bg-white text-stone-900 ring-black/10 hover:bg-stone-50'}`}
              >
                <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg ring-1 ring-black/10">
                  <Miniatura pieza={pieza} producto={producto} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-tight">{producto.nombre}</span>
                  <span className={`mt-0.5 flex items-center gap-1.5 text-xs ${activo ? 'text-stone-300' : 'text-stone-500'}`}>
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${PUNTO_DE_ESTADO[estado.tono]}`} />
                    {estado.texto}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Para qué sale lo que se edita: el perfil (la imagen del producto de siempre),
 * un flyer o la ficha del catálogo. Va arriba de todo y cambia lo que muestra el editor.
 */
function SelectorDeUso({ valor, alElegir }: { valor: Uso; alElegir: (uso: Uso) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold" id="para-usar-en">Para usar en</p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="para-usar-en">
        {USOS.map((u) => (
          <button key={u} type="button" role="radio" data-uso={u} aria-checked={valor === u} onClick={() => alElegir(u)}
            className={`min-h-11 rounded-xl px-2 py-2 text-left ring-1 transition ${valor === u ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white ring-stone-300 hover:bg-stone-100'}`}>
            <span className="block text-sm font-semibold leading-tight">{NOMBRE_DE_USO[u]}</span>
            <span className={`hidden text-xs leading-snug sm:block ${valor === u ? 'text-stone-200' : 'text-stone-500'}`}>{DETALLE_DE_USO[u]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Las herramientas de la imagen como pestañas, igual que el panel lateral de un editor. */
function PanelDeHerramientas({ nombre, herramientas, activa, alElegir, children, debajo }: {
  nombre: string;
  herramientas: Herramienta[];
  activa: Herramienta;
  alElegir: (h: Herramienta) => void;
  children: ReactNode;
  /** Debajo de las herramientas: las capas de la presentación. */
  debajo?: ReactNode;
}) {
  const base = `herramienta-${nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  function alTeclear(evento: KeyboardEvent<HTMLDivElement>) {
    const actual = herramientas.indexOf(activa);
    const siguiente = { ArrowRight: actual + 1, ArrowLeft: actual - 1, Home: 0, End: herramientas.length - 1 }[evento.key];
    if (siguiente === undefined) return;
    evento.preventDefault();
    const destino = herramientas[(siguiente + herramientas.length) % herramientas.length]!;
    alElegir(destino);
    document.getElementById(`${base}-${destino}`)?.focus();
  }
  return (
    <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-black/10 lg:sticky lg:top-32 lg:self-start">
      <p className="hidden px-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 lg:block">Herramientas</p>
      <div
        role="tablist"
        aria-label={`Herramientas de ${nombre}`}
        onKeyDown={alTeclear}
        className="grid gap-1 rounded-xl bg-stone-100 p-1"
        style={{ gridTemplateColumns: `repeat(${herramientas.length}, minmax(0, 1fr))` }}
      >
        {herramientas.map((h) => {
          const elegida = h === activa;
          return (
            <button
              key={h}
              id={`${base}-${h}`}
              type="button"
              role="tab"
              aria-selected={elegida}
              aria-controls={`${base}-panel`}
              tabIndex={elegida ? 0 : -1}
              onClick={() => alElegir(h)}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-semibold transition sm:flex-row sm:gap-1.5 sm:text-sm ${elegida ? 'bg-white text-stone-900 shadow-sm ring-1 ring-black/10' : 'text-stone-600 hover:text-stone-900'}`}
            >
              <span aria-hidden="true" className="text-base leading-none">{ICONO_DE_HERRAMIENTA[h]}</span>
              {NOMBRE_DE_HERRAMIENTA[h]}
            </button>
          );
        })}
      </div>
      <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-${activa}`} className="space-y-2 [&>section]:border-t-0 [&>section]:pt-0">
        {AYUDA_DE_HERRAMIENTA[activa] && <p className="text-sm text-stone-600">{AYUDA_DE_HERRAMIENTA[activa]}</p>}
        {children}
      </div>
      {debajo}
    </div>
  );
}

/**
 * Mantener la foto con su fondo original, sin recorte ni escena: así se ve
 * en el mosaico tal cual la tomó o la eligió. Va arriba de Fondo y de Escenas con IA.
 */
function MantenerFondo({ enUso, ocupado, alMantener }: { enUso: boolean; ocupado: boolean; alMantener: () => void }) {
  return (
    <button type="button" aria-pressed={enUso} disabled={ocupado || enUso} onClick={alMantener}
      className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ring-1 transition ${enUso ? 'bg-emerald-50 text-emerald-950 ring-emerald-200' : 'bg-white ring-stone-300 hover:bg-stone-50'}`}>
      <span aria-hidden="true" className="text-base leading-none">{enUso ? '✓' : '◻'}</span>
      <span className="min-w-0">
        <span className="block font-semibold">Mantener la foto de fondo</span>
        <span className="block text-xs opacity-80">{enUso ? 'Se ve tu foto con su fondo, igual que en el catálogo.' : 'Quita el recorte o la escena y deja tu foto como está.'}</span>
      </span>
    </button>
  );
}

/**
 * Una imagen abierta en el editor: el lienzo al centro, con su nombre, su
 * estado y las decisiones debajo, y las herramientas (fondo, foto y escenas)
 * en el panel de al lado. En el celular el panel queda debajo del lienzo.
 */
/** Lo que el dueño cambia de una imagen y se puede deshacer: el recorte con su fondo y la escena con IA. */
interface EstadoDeImagen {
  recorte: Recorte | null;
  escenaId: string | null;
}

function estadoDeImagen(pieza: PiezaGuardada): EstadoDeImagen {
  return { recorte: pieza.composicion.recorte ?? null, escenaId: pieza.composicion.escena?.id ?? null };
}

function mismoRecorte(a: Recorte | null, b: Recorte | null): boolean {
  if (!a || !b) return a === b;
  return a.ruta === b.ruta && a.fondo === b.fondo && a.metodo === b.metodo && mismaPosicionDeRecorte(a.posicion, b.posicion);
}

function EditorDePieza({ pieza, producto, moneda, marca, metodo, rehaciendo, decidible, alDecidir, alGuardarRecorte, escenas, nivel, disponibles, alCrearEscena, alUsarEscena, fotoParaProducto, rubro, nombreEnCatalogo, esquinas, alEditarNombre, alEditarEtiqueta }: {
  pieza: PiezaGuardada | null;
  producto: ProductoGuardado;
  moneda: string;
  /** El nombre que dice su ficha: es el que se ve en el mosaico del catálogo. */
  nombreEnCatalogo: string;
  /** Las esquinas de las tarjetas del mosaico, como en el catálogo. */
  esquinas: Presentacion['esquinas'];
  /** Cambia el nombre de su ficha (capa Nombre). Sin ficha todavía, no se puede. */
  alEditarNombre?: (nombre: string) => Promise<void>;
  /** Cambia el precio y la insignia (capas Precio e Insignia). */
  alEditarEtiqueta?: (etiqueta: EtiquetaDeProducto) => Promise<void>;
  marca: Marca;
  metodo: MetodoDeRecorte;
  rehaciendo: boolean;
  decidible: boolean;
  alDecidir: (decision: DecisionDePieza, comentario?: string) => Promise<void>;
  alGuardarRecorte: (cambio: CambioDeRecorte) => Promise<void>;
  escenas: EscenaConUrl[];
  nivel: NivelDeDetalle;
  disponibles: DisponibilidadDeNiveles | null;
  alCrearEscena: (idea: string | undefined, nivel: NivelDeDetalle, estilo?: EstiloCreativo) => Promise<void>;
  alUsarEscena: (escenaId: string | null) => Promise<void>;
  /** Para un producto sin foto: "Adjuntar imagen" (subir, buscar en la web o crear con IA). */
  fotoParaProducto?: (control: { abierto: boolean; alCambiarAbierto: (abierto: boolean) => void }) => ReactNode;
  /** El rubro del negocio: ordena los estilos de foto que se le ofrecen. */
  rubro?: string;
}) {
  const [vista, setVista] = useState<VistaDeRecorte | null>(null);
  const [adjuntando, setAdjuntando] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<Herramienta | null>(null);
  // Los cambios guardados de esta imagen, para deshacerlos. Una imagen nueva (pedir otra) empieza sin historial.
  const [cambios, setCambios] = useState<{ piezaId: string | null; historial: Historial<EstadoDeImagen> }>({ piezaId: null, historial: historialVacio() });
  const historial = pieza && cambios.piezaId === pieza.id ? cambios.historial : historialVacio<EstadoDeImagen>();
  const contenedor = useRef<HTMLElement | null>(null);

  /** Guarda un cambio de la imagen y anota cómo estaba antes, para poder deshacerlo. */
  async function conHistorial(accion: () => Promise<void>) {
    if (!pieza) return;
    const { id } = pieza;
    const antes = estadoDeImagen(pieza);
    await accion();
    setCambios((c) => ({ piezaId: id, historial: anotar(c.piezaId === id ? c.historial : historialVacio<EstadoDeImagen>(), antes) }));
  }

  /** Lleva la imagen a un estado que ya tuvo: el recorte y la escena de ese momento. */
  async function irA(destino: EstadoDeImagen) {
    if (!pieza) return;
    const actual = estadoDeImagen(pieza);
    if (!mismoRecorte(actual.recorte, destino.recorte)) await alGuardarRecorte(destino.recorte ? { restaurar: destino.recorte } : null);
    if (actual.escenaId !== destino.escenaId) await alUsarEscena(destino.escenaId);
  }

  async function moverEnHistorial(direccion: 'deshacer' | 'rehacer') {
    if (!pieza || ocupado) return;
    const paso = (direccion === 'deshacer' ? deshacer : rehacer)(historial, estadoDeImagen(pieza));
    if (!paso) return;
    const { id } = pieza;
    setOcupado(true);
    setError(null);
    try {
      await irA(paso.valor);
      setCambios({ piezaId: id, historial: paso.historial });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function volverAlOriginal() {
    if (!pieza || ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await conHistorial(() => irA({ recorte: null, escenaId: null }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  // Mientras se prueba un fondo sin guardar, deshacer actúa sobre esos ajustes.
  useAtajosDeHistorial(contenedor, {
    deshacer: () => (vista ? vista.historial.deshacer() : void moverEnHistorial('deshacer')),
    rehacer: () => (vista ? vista.historial.rehacer() : void moverEnHistorial('rehacer')),
  });

  async function decidir(decision: DecisionDePieza, texto?: string) {
    setOcupado(true);
    setError(null);
    try {
      await alDecidir(decision, texto);
      setPidiendo(false);
      setComentario('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const lienzo = 'flex justify-center rounded-2xl bg-stone-200/70 p-3 ring-1 ring-black/5 sm:p-6';
  const puntos = { backgroundImage: 'radial-gradient(rgba(0,0,0,0.07) 1px, transparent 1px)', backgroundSize: '14px 14px' };

  if (!pieza) {
    return (
      <article aria-label={producto.nombre} className="space-y-3 text-stone-900">
        <div className={lienzo} style={puntos}>
          <div className="flex aspect-square w-full max-w-[34rem] animate-pulse flex-col items-center justify-center gap-2 rounded-xl bg-white/70 text-sm text-stone-500">
            <span aria-hidden="true" className="text-2xl">✦</span>
            Preparando…
          </div>
        </div>
        <h3 className="text-lg font-semibold">{producto.nombre}</h3>
      </article>
    );
  }

  const { composicion } = pieza;
  const estado = estadoDePieza(pieza, rehaciendo);
  const fotoUrl = composicion.origen !== 'sin_foto' ? producto.foto_url : null;
  // Mientras se prueba un fondo, la imagen grande lo muestra.
  const composicionVista = vista
    ? { ...composicion, recorte: { ruta: 'vista-previa', fondo: vista.fondo, metodo: composicion.recorte?.metodo ?? 'rapido' as const, posicion: vista.posicion } }
    : composicion;
  const recorteVista = vista ? vista.url : pieza.recorte_url;

  const precioTexto = producto.precio != null ? formatearPrecio(producto.precio, moneda) : 'Precio a consultar';
  const sinCambios = !composicion.recorte && !composicion.escena;
  // "Foto": subir, buscar o crear la imagen. Sirve para un producto sin foto y para cambiar la de uno que ya tiene.
  const puedeAdjuntar = !rehaciendo && !!fotoParaProducto;
  // Mientras prueba un fondo, se queda en esa herramienta hasta guardar o cancelar.
  const herramientas: Herramienta[] = rehaciendo
    ? []
    : vista ? ['fondo'] : [...(fotoUrl ? ['fondo' as const] : []), ...(puedeAdjuntar ? ['foto' as const] : []), 'escenas' as const];
  // Si la herramienta elegida ya no aplica (por ejemplo, el producto ya tiene foto), se abre la primera.
  const activa: Herramienta | undefined = elegida && herramientas.includes(elegida) ? elegida : herramientas[0];

  return (
    <article ref={contenedor} aria-label={producto.nombre} className="grid grid-cols-1 gap-4 text-stone-900 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)]">
      <div className="min-w-0 space-y-3">
        {!rehaciendo && (
          <BarraDeHistorial
            nombre={producto.nombre}
            puedeDeshacer={vista ? vista.historial.puedeDeshacer : historial.pasado.length > 0}
            puedeRehacer={vista ? vista.historial.puedeRehacer : historial.futuro.length > 0}
            alDeshacer={() => (vista ? vista.historial.deshacer() : void moverEnHistorial('deshacer'))}
            alRehacer={() => (vista ? vista.historial.rehacer() : void moverEnHistorial('rehacer'))}
            original={{ disponible: !vista && Boolean(composicion.recorte || composicion.escena), alVolver: () => void volverAlOriginal() }}
            ocupado={ocupado}
          />
        )}
        <div className={`${lienzo} ${pieza.aprobada === null && decidible ? 'ring-2 ring-amber-300' : ''}`} style={puntos}>
          {/* La imagen tal como se ve en el mosaico del catálogo: lo que se edita aquí es lo que ven sus clientes. */}
          <figure aria-label={`Imagen de ${producto.nombre}`}
            data-escena={!vista && fotoUrl && composicion.escena && pieza.escena_url ? composicion.escena.id : undefined}
            className={`relative aspect-square w-full max-w-[34rem] overflow-hidden shadow-lg shadow-black/10 ring-1 ring-black/5 lg:max-w-[min(34rem,calc(100dvh-17rem))] ${ESQUINAS_DEL_MOSAICO[esquinas]}`}
            style={{ background: 'var(--color-secundario)' }}>
            <ContenidoDelMosaico
              nombre={nombreEnCatalogo}
              precio={precioTexto}
              insignia={producto.insignia}
              esquinas={esquinas}
              imagen={<FotoDeFicha nombre={producto.nombre} fotoUrl={producto.foto_url} composicion={composicionVista} recorteUrl={recorteVista} escenaUrl={vista ? null : pieza.escena_url} marca={marca} alMoverRecorte={vista?.alMover} />}
            />
          </figure>
        </div>

        <div className="space-y-2 rounded-2xl bg-white p-3 ring-1 ring-black/10 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-semibold leading-tight">{producto.nombre}</h3>
            <Insignia tono={estado.tono}>{estado.texto}</Insignia>
          </div>
          <p className="text-sm text-stone-600">
            {/* Sin foto, el motivo ya lo dice: no se repite. */}
            {composicion.origen !== 'sin_foto' && <span className="font-medium">{ORIGEN[composicion.origen]}. </span>}
            {composicion.motivo ?? composicion.nota}
          </p>
          {composicion.preferencias && (
            <p className="text-xs text-stone-500">{textoDePreferenciasUsadas(composicion.preferencias)}</p>
          )}
          {composicion.avisos.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
              {composicion.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}
            </ul>
          )}
          {decidible && !rehaciendo && !vista && (
            <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
              {pieza.aprobada !== true && (
                <Boton tamano="sm" disabled={ocupado} onClick={() => void decidir('aprobar')}>
                  Aprobar
                </Boton>
              )}
              {composicion.origen === 'agente' && (
                <Boton tamano="sm" variante="secundario" disabled={ocupado} onClick={() => void decidir('usar_original')}>
                  Usar mi foto original
                </Boton>
              )}
              {!pidiendo && composicion.origen !== 'sin_foto' && (
                <Boton tamano="sm" variante="secundario" disabled={ocupado} onClick={() => setPidiendo(true)}>
                  Pedir otra
                </Boton>
              )}
            </div>
          )}
          {pidiendo && (
            <form
              className="space-y-2 border-t border-stone-100 pt-3"
              aria-label={`Pedir otra imagen de ${producto.nombre}`}
              onSubmit={(e) => { e.preventDefault(); void decidir('pedir_otra', comentario); }}
            >
              <label className="etiqueta">
                ¿Qué cambiarías?
                <textarea
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  rows={2}
                  placeholder="Por ejemplo: que se vea la torta entera, con un fondo más claro"
                  className="campo"
                />
              </label>
              <p className="text-xs text-stone-500">
                Lo tendremos en cuenta también en las próximas imágenes de {producto.tipo === 'servicio' ? 'servicios' : 'productos'} como este.
              </p>
              <div className="flex flex-wrap gap-2">
                <Boton type="submit" tamano="sm" cargando={ocupado} disabled={!comentario.trim()}>
                  Pedir otra versión
                </Boton>
                <Boton tamano="sm" variante="fantasma" onClick={() => setPidiendo(false)}>Cancelar</Boton>
              </div>
            </form>
          )}
          {error && <Aviso tono="error" role="alert">{error}</Aviso>}
        </div>
      </div>

      {activa && (
        <PanelDeHerramientas nombre={producto.nombre} herramientas={herramientas} activa={activa} alElegir={setElegida}
          debajo={!vista && (
            <CapasDeLaPresentacion nombre={`la imagen de ${producto.nombre}`} capas={[
              {
                clave: 'foto', nombre: 'Foto',
                valor: !fotoUrl ? 'Sin foto'
                  : `${composicion.escena ? 'Escena con IA' : composicion.recorte ? 'Recortada, con fondo de marca' : 'La foto con su fondo'}${producto.foto_ilustrativa ? ' · Imagen ilustrativa' : ''}`,
                alTocar: () => setElegida(fotoUrl ? 'fondo' : puedeAdjuntar ? 'foto' : 'escenas'),
              },
              {
                clave: 'insignia', nombre: 'Insignia', valor: producto.insignia || 'Sin insignia',
                detalle: alEditarEtiqueta && (
                  <CampoDeCapa etiqueta="Insignia" inicial={producto.insignia ?? ''} maximo={LARGO_DE_INSIGNIA} ayuda='Un aviso corto, como "Nuevo" u "Oferta". Vacío: sin insignia.'
                    alGuardar={(texto) => alEditarEtiqueta({ precio: producto.precio, insignia: texto.trim() || null })} />
                ),
              },
              {
                clave: 'nombre', nombre: 'Nombre', valor: nombreEnCatalogo,
                detalle: alEditarNombre && (
                  <CampoDeCapa etiqueta="Nombre en el catálogo" inicial={nombreEnCatalogo} alGuardar={alEditarNombre} />
                ),
              },
              {
                clave: 'precio', nombre: 'Precio', valor: precioTexto,
                detalle: alEditarEtiqueta && (
                  <CampoDeCapa etiqueta="Precio" inicial={producto.precio != null ? String(producto.precio) : ''} modoDeTeclado="decimal" ayuda="Vacío: precio a consultar."
                    alGuardar={(texto) => {
                      const precio = leerPrecio(texto);
                      if (precio !== null && Number.isNaN(precio)) return Promise.reject(new Error('Escribe el precio con números, por ejemplo 45.90.'));
                      return alEditarEtiqueta({ precio, insignia: producto.insignia ?? null });
                    }} />
                ),
              },
            ]} />
          )}>
          {(activa === 'fondo' || activa === 'escenas') && fotoUrl && !vista && (
            <MantenerFondo enUso={sinCambios} ocupado={ocupado} alMantener={() => void volverAlOriginal()} />
          )}
          {activa === 'fondo' && fotoUrl && (
            <RecorteDePieza
              pieza={pieza}
              fotoUrl={fotoUrl}
              marca={marca}
              metodo={metodo}
              nombre={producto.nombre}
              alGuardar={(cambio) => conHistorial(() => alGuardarRecorte(cambio))}
              alVerPrevia={setVista}
            />
          )}
          {activa === 'foto' && !vista && fotoParaProducto?.({ abierto: adjuntando, alCambiarAbierto: setAdjuntando })}
          {activa === 'escenas' && (
              <EscenasDePieza
                productoId={producto.id}
                nombre={producto.nombre}
                tipo={producto.tipo === 'servicio' ? 'servicio' : 'producto'}
                rubro={rubro}
                fotoUrl={fotoUrl}
                escenas={escenas}
                nivel={nivel}
                disponibles={disponibles}
                enUso={composicion.escena?.id ?? null}
                sinFoto={!fotoUrl}
                alAdjuntar={puedeAdjuntar ? () => { setAdjuntando(true); setElegida('foto'); } : undefined}
                alCrear={alCrearEscena}
                alUsar={(escenaId) => conHistorial(() => alUsarEscena(escenaId))}
              />
          )}
        </PanelDeHerramientas>
      )}
    </article>
  );
}

/**
 * HU07 y HU09 (interfaz FIA-5): las imágenes que preparó el Diseñador, una
 * por producto. El dueño aprueba cada una, vuelve a su foto original o pide
 * otra con un comentario. El catálogo se arma cuando decidió todas.
 */
export function Imagenes({ servicio, negocio, situacion, alEditarEtiqueta, pedidoDeFicha }: {
  servicio: Servicio;
  /** "Editar ficha" desde el catálogo: abre ese producto en "Ficha del catálogo" con el formulario debajo. */
  pedidoDeFicha?: { productoId: string; vez: number } | null;
  negocio: NegocioGuardado;
  situacion: Situacion;
  /** Cambia el precio y la insignia de un producto (desde las capas), como en el catálogo. */
  alEditarEtiqueta?: (productoId: string, etiqueta: EtiquetaDeProducto) => Promise<void>;
}) {
  const { ejecucion, piezas, pasos } = situacion;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nivel, setNivel] = useState<NivelDeDetalle>(negocio.nivel_detalle ?? NIVEL_POR_DEFECTO);
  const [armando, setArmando] = useState<string | null>(null);
  const [errorDeDescarga, setErrorDeDescarga] = useState<string | null>(null);
  const disponibles = useModelosDisponibles(() => servicio.modelosDisponibles());
  // El producto abierto en el editor. Sin elegir, se abre el primero que falta revisar.
  const [elegido, setElegido] = useState<string | null>(null);
  // Lo que muestra el editor: el perfil (la imagen del mosaico), un flyer o la ficha del catálogo.
  const [vista, setVista] = useState<Uso>('perfil');
  const elegirVista = setVista;
  // El pedido de editar una ficha que llegó del catálogo, hasta que el editor lo abre.
  const [fichaPorAbrir, setFichaPorAbrir] = useState<{ productoId: string; vez: number } | null>(null);
  useEffect(() => {
    if (!pedidoDeFicha) return;
    setElegido(pedidoDeFicha.productoId);
    setVista('catalogo');
    setFichaPorAbrir(pedidoDeFicha);
  }, [pedidoDeFicha]);
  const primeroPorRevisar = negocio.productos.find((p) => piezas.find((x) => x.producto_id === p.id)?.aprobada === null)?.id ?? null;
  // Al empezar la revisión queda fijo, para que no salte a otro al aprobar.
  useEffect(() => {
    if (elegido === null && ejecucion?.etapa === 'revision_imagenes' && primeroPorRevisar) setElegido(primeroPorRevisar);
  }, [elegido, ejecucion?.etapa, primeroPorRevisar]);
  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  if (!aprobada || !ejecucion) return null;

  // El nivel se elige al generar cada imagen; queda elegido el último que usó.
  async function generar(productoId: string, idea: string | undefined, nivelElegido: NivelDeDetalle, estilo?: EstiloCreativo) {
    await servicio.generarEscena(negocio.id, productoId, idea, nivelElegido, undefined, estilo);
    setNivel(nivelElegido);
  }

  const etapa = ETAPAS.indexOf(ejecucion.etapa);
  const enRevision = ejecucion.etapa === 'revision_imagenes';
  const revisadas = etapa > ETAPAS.indexOf('revision_imagenes');
  const espera = motivoDeEspera(ejecucion) === 'revisar_imagenes';
  const piezaDe = (productoId: string) => piezas.find((p) => p.producto_id === productoId) ?? null;
  const rehaciendo = (productoId: string) => pasos.some((p) =>
    p.agente === 'disenador' && p.producto_id === productoId && (p.estado === 'en_cola' || p.estado === 'trabajando'));
  const enCamino = negocio.productos.filter((p) => rehaciendo(p.id)).length;
  const porDecidir = piezasPorDecidir(piezas);
  const sinDecidir = piezas.filter((p) => p.aprobada === null).length;
  const producto = negocio.productos.find((p) => p.id === elegido)
    ?? negocio.productos.find((p) => piezaDe(p.id)?.aprobada === null)
    ?? negocio.productos[0];

  // Como en el catálogo: la presentación que eligió el Estratega y lo que va arriba del nombre.
  const presentacion = presentacionDe(aprobada, negocio.rubro);
  const fichaDe = (productoId: string) => situacion.catalogo.fichas.find((f) => f.producto_id === productoId) ?? null;
  const antetituloDe = (ficha: Ficha | null) => {
    const categoria = situacion.catalogo.categorias.find((c) => c.id === ficha?.categoria_id);
    return categoria ? nombreCompleto(categoria, situacion.catalogo.categorias) : negocio.rubro;
  };
  const fichaEditable = fichasEditables(ejecucion);
  async function editarNombre(productoId: string, nombre: string) {
    const ficha = fichaDe(productoId);
    if (!ficha) throw new Error('Su ficha todavía se está escribiendo.');
    const lectura = FichaContenido.safeParse({ ...contenidoDeFicha(ficha), nombre: nombre.trim() });
    if (!lectura.success) throw new Error(lectura.error.issues[0]?.message ?? 'Revisa el nombre.');
    await servicio.editarFicha(negocio.id, productoId, lectura.data);
  }
  /** La sección del catálogo de cada producto, para la ficha. */
  const seccionDe = (productoId: string) => {
    const ficha = situacion.catalogo.fichas.find((f) => f.producto_id === productoId);
    return situacion.catalogo.categorias.find((c) => c.id === ficha?.categoria_id)?.nombre ?? null;
  };
  const paraEditar = negocio.productos.map((p): ProductoDelFlyer => {
    const pieza = piezaDe(p.id);
    return {
      id: p.id, nombre: p.nombre, precio: p.precio,
      caracteristicas: situacion.catalogo.fichas.find((f) => f.producto_id === p.id)?.caracteristicas ?? [],
      fotoUrl: p.foto_url, ilustrativa: p.foto_ilustrativa,
      recorteUrl: pieza?.composicion.recorte ? pieza.recorte_url ?? null : null,
      escenaUrl: pieza?.escena_url ?? null,
      fondoDeMarca: pieza?.composicion.recorte?.fondo ?? null,
      categoria: seccionDe(p.id),
    };
  });

  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Imágenes" className="space-y-4">
      <header className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold sm:text-3xl">Tus imágenes</h2>
          <p className="max-w-3xl text-stone-600">
            Elige un producto, revisa su imagen y ajústala con las herramientas. Usamos siempre tu foto original: solo cambiamos el encuadre, la luz y el fondo de tu marca.
          </p>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-3 ring-1 ring-black/10 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-sm font-semibold">
              {enRevision || revisadas
                ? `${piezas.length - porDecidir} de ${negocio.productos.length} aprobadas`
                : `${piezas.length} de ${negocio.productos.length} listas`}
            </p>
            <BarraDeAvance
              etiqueta="Imágenes aprobadas"
              valor={negocio.productos.length === 0 ? 0 : (enRevision || revisadas ? piezas.length - porDecidir : piezas.length) / negocio.productos.length}
              className="text-emerald-600"
            />
          </div>
        </div>
      </header>

      {revisadas && (
        <p role="status" className="rounded-2xl bg-emerald-50 p-4 text-emerald-950 ring-1 ring-emerald-200">
          Aprobaste las imágenes. Con ellas armamos tus descargas: el catálogo en PDF, una imagen por producto y la lista en Excel.
        </p>
      )}

      <ConMarca marca={aprobada}>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[13rem_minmax(0,1fr)]">
          <TiraDeProductos productos={negocio.productos} elegido={producto?.id ?? ''} alElegir={setElegido} piezaDe={piezaDe} rehaciendo={rehaciendo} />
          {/* Arriba, para qué sale; debajo, el editor de eso. Los dos editores quedan montados para no perder lo hecho al cambiar. */}
          <div id="edicion-por-capas" tabIndex={-1} className="min-w-0 scroll-mt-4 space-y-3 outline-none">
            <SelectorDeUso valor={vista} alElegir={elegirVista} />
            <div hidden={vista !== 'perfil'}>
              {producto && (
                <EditorDePieza
                  key={producto.id}
                  pieza={piezaDe(producto.id)}
                  producto={producto}
                  moneda={negocio.moneda}
                  nombreEnCatalogo={fichaDe(producto.id)?.nombre ?? producto.nombre}
                  esquinas={presentacion.esquinas}
                  alEditarNombre={fichaEditable && fichaDe(producto.id) ? (nombre) => editarNombre(producto.id, nombre) : undefined}
                  alEditarEtiqueta={alEditarEtiqueta ? (etiqueta) => alEditarEtiqueta(producto.id, etiqueta) : undefined}
                  rubro={negocio.rubro}
                  marca={aprobada}
                  metodo={servicio.modo === 'demo' ? 'rapido' : 'modelo'}
                  rehaciendo={rehaciendo(producto.id)}
                  decidible={enRevision}
                  alDecidir={(decision, comentario) => servicio.decidirPieza(negocio.id, piezaDe(producto.id)!.id, decision, comentario)}
                  alGuardarRecorte={(cambio) => servicio.guardarRecorte(negocio.id, piezaDe(producto.id)!.id, cambio)}
                  escenas={situacion.escenas?.[producto.id] ?? []}
                  nivel={nivel}
                  alCrearEscena={(idea, nivelElegido, estilo) => generar(producto.id, idea, nivelElegido, estilo)}
                  disponibles={disponibles}
                  alUsarEscena={(escenaId) => servicio.usarEscena(negocio.id, piezaDe(producto.id)!.id, escenaId)}
                  fotoParaProducto={(enRevision || revisadas) && ejecucion.estado !== 'cancelada' ? ({ abierto, alCambiarAbierto }) => (
                    <AdjuntarImagen
                      productoId={producto.id}
                      nombre={producto.nombre}
                      consultaInicial={consultaDeFotos(producto, negocio.rubro)}
                      encontradas={situacion.imagenes_encontradas.filter((i) => i.producto_id === producto.id && i.estado === 'propuesta')}
                      busquedasHechas={situacion.busquedas_de_fotos?.[producto.id] ?? 0}
                      escenas={situacion.escenas?.[producto.id] ?? []}
                      nivel={nivel}
                      disponibles={disponibles}
                      abierto={abierto}
                      alCambiarAbierto={alCambiarAbierto}
                      alBuscar={(consulta) => servicio.buscarFotos(negocio.id, producto.id, consulta)}
                      alUsar={(imagenId) => servicio.usarFotoEncontrada(negocio.id, imagenId)}
                      alSubir={(archivo) => servicio.subirFotoDeProducto(negocio.id, producto.id, archivo)}
                      alCrearConIa={(idea, nivelElegido) => generar(producto.id, idea, nivelElegido)}
                      alUsarConIa={(escenaId) => servicio.usarEscenaComoFoto(negocio.id, escenaId)}
                    />
                  ) : undefined}
                />
              )}
            </div>
            <div hidden={vista !== 'catalogo'}>
              {producto && (
                <FichaEnElEditor
                  key={producto.id}
                  ficha={fichaDe(producto.id)}
                  producto={producto}
                  pieza={piezaDe(producto.id)}
                  marca={aprobada}
                  moneda={negocio.moneda}
                  presentacion={presentacion}
                  antetitulo={antetituloDe(fichaDe(producto.id))}
                  numero={negocio.productos.findIndex((p) => p.id === producto.id) + 1}
                  categorias={situacion.catalogo.categorias}
                  editable={fichaEditable}
                  alEditarFicha={(contenido) => servicio.editarFicha(negocio.id, producto.id, contenido)}
                  alMover={(categoriaId) => servicio.moverProducto(negocio.id, producto.id, categoriaId)}
                  alCrearSeccion={async (nombre) => {
                    const seccion = await servicio.crearSeccion(negocio.id, nombre);
                    await servicio.moverProducto(negocio.id, producto.id, seccion.id);
                  }}
                  alEditarEtiqueta={alEditarEtiqueta ? (etiqueta) => alEditarEtiqueta(producto.id, etiqueta) : undefined}
                  alIrALaFoto={() => elegirVista('perfil')}
                  abrirEdicion={fichaPorAbrir?.productoId === producto.id ? fichaPorAbrir.vez : undefined}
                  alAbrirEdicion={() => setFichaPorAbrir(null)}
                />
              )}
            </div>
            {paraEditar.length > 0 && (
              <div hidden={vista !== 'flyer'}>
              <EditorDeFlyer
                etiqueta="Edición por capas"
                uso="flyer"
                productoElegido={producto?.id}
                negocio={{ id: negocio.id, nombre: negocio.nombre, frase: negocio.frase, moneda: negocio.moneda, logoUrl: negocio.logo_url, contacto: negocio.redes ?? {}, rubro: negocio.rubro }}
                marca={aprobada}
                productos={paraEditar}
                metodoDeRecorte={servicio.modo === 'demo' ? 'rapido' : 'modelo'}
                ocupado={armando}
                alLeerReferencia={(imagen) => servicio.leerReferencia(negocio.id, imagen)}
                alPedirMaquetas={() => servicio.maquetasDelRubro(negocio.id)}
                alPedirInspiracion={(buscar) => servicio.inspiracionDeInternet(negocio.id, buscar)}
                alGuardarMaqueta={(receta) => void servicio.guardarMaqueta(negocio.id, receta).catch(() => undefined)}
                alDescargar={(p, formato, armar, uso) => {
                  const clave = `${uso}-${p.id}-${formato}`;
                  setArmando(clave);
                  setErrorDeDescarga(null);
                  void armar()
                    .then((blob) => bajar(blob, nombreDeArchivo(negocio.nombre, 'jpg', `${p.nombre} ${NOMBRE_DE_USO[uso]} ${MEDIDA_DE_FLYER[formato].nombre}`)))
                    .catch((e: Error) => setErrorDeDescarga(`No se pudo armar la imagen: ${e.message}`))
                    .finally(() => setArmando(null));
                }}
              />
              </div>
            )}
          </div>
        </div>
      </ConMarca>

      {espera && (
        <div className="sticky bottom-3 z-10 flex flex-col gap-2 rounded-2xl bg-stone-900 p-3 text-white shadow-xl sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
          <div className="min-w-0">
            {/* Cuántas faltan ya lo dice el avance de arriba; aquí solo lo que toca hacer. */}
            <p className="text-sm font-semibold sm:text-base">
              {porDecidir > 0 ? 'Las imágenes están listas para que las revises.' : 'Ya decidiste todas: arma tu catálogo.'}
            </p>
            {enCamino > 0 && (
              <p className="text-sm text-stone-300">Estamos preparando {enCamino} que pediste cambiar.</p>
            )}
            {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
          </div>
          <div className="grid shrink-0 auto-cols-fr grid-flow-col gap-2 sm:flex">
            {sinDecidir > 0 && (
              <Boton variante="contorno" disabled={ocupado} onClick={() => void hacer(() => servicio.aprobarTodasLasPiezas(negocio.id))}>
                {sinDecidir === 1 ? 'Aprobar la que falta' : `Aprobar las ${sinDecidir} que faltan`}
              </Boton>
            )}
            <Boton variante="claro" cargando={ocupado} disabled={porDecidir > 0 || enCamino > 0} onClick={() => void hacer(() => servicio.imagenesRevisadas(negocio.id))}>
              Armar el catálogo
            </Boton>
          </div>
        </div>
      )}

      {errorDeDescarga && <Aviso tono="error" role="alert">{errorDeDescarga}</Aviso>}
    </section>
  );
}
