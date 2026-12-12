import { useEffect, useMemo, useState, type ComponentType, type FormEvent } from 'react';
import { textoDePrecio, type EstiloDePresentacion, type ResultadoDeFotosParaNuevo } from '@crearticulo/agents';
import { disenoDelCatalogo } from '@crearticulo/templates';
import {
  calendarioDelPlan,
  planDeLaSemana,
  textoDeOferta,
  type CatalogoExportable,
  type ProductoExportable,
  type PublicacionPlaneada,
} from '@crearticulo/templates/descargas';
import { leerPrecio } from '../borrador.ts';
import { Boton } from '../componentes/ui.tsx';
import { IlustracionDeEntrega, type ClaveDeIlustracion } from '../componentes/IlustracionDeEntrega.tsx';
import { coloresDeMarca } from '../componentes/MiniaturaDeDiseno.tsx';
import type { FormatoDePieza } from '../plantillas/formatos.ts';
import { type EleccionDeEntregas } from '../preferencias.ts';
import { DATOS_DE_ENTREGABLE, QueRecibir } from './QueRecibir.tsx';
import { domingoDe, guardarOferta, leerOferta, ofertaVencida, semanaDeUso, type OfertaGuardada } from '../preferencias.ts';
import type { CategoriaGuardada, EtiquetaDeProducto, NegocioGuardado, ProductoNuevo, BusquedaDeFotoNueva } from '../servicio/tipos.ts';
import { AgregarProducto } from './AgregarProducto.tsx';
import { nombreCompleto, opcionesDeSeccion } from './Catalogo.tsx';

const FECHA_CORTA = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'short' });

function aFecha(texto: string): Date {
  const [a, m, d] = texto.split('-').map(Number);
  return new Date(a!, m! - 1, d!);
}

/** El lunes de la semana de `hoy`: así la cuenta de semanas no cambia de un día a otro. */
function lunesDe(hoy: Date): Date {
  const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  fecha.setDate(fecha.getDate() - ((fecha.getDay() + 6) % 7));
  return fecha;
}

export type Pie = ComponentType<{ titulo: string; texto: string }>;

/**
 * Lo que ve el dueño cuando su equipo termina, y cada vez que vuelve: lo que
 * se lleva en tres botones grandes y lo que puede pedir esta semana (productos
 * nuevos, una oferta y el plan de publicaciones). Aquí está la razón de usar
 * agentes: el mismo trabajo, hecho de nuevo cada semana sin empezar de cero.
 */
export function Entrega({
  negocio, exportable, productos, categorias, ocupado, Pie,
  entregas, alCambiarEntregas, estilo,
  alVisualizarPdf, alDescargarImagenes, alDescargarExcel, alDescargarPlan, alDescargarPieza, alDescargarCalendario, armarPieza,
  alAgregarProducto, alEditarEtiqueta, buscarFotosParaNuevo, crearSeccion,
}: {
  negocio: NegocioGuardado;
  exportable: CatalogoExportable;
  productos: ProductoExportable[];
  categorias: CategoriaGuardada[];
  ocupado: string | null;
  Pie: Pie;
  /** FIA-9: lo que el dueño eligió recibir; solo eso sale en los botones grandes. */
  entregas: EleccionDeEntregas;
  alCambiarEntregas: (eleccion: EleccionDeEntregas) => void;
  /** La presentación que el equipo eligió para la marca: su diseño es el del catálogo si el dueño no elige otro. */
  estilo: EstiloDePresentacion;
  /** Abre "Visualizar catálogo": el diseño, la vista previa y la descarga. */
  alVisualizarPdf: () => void;
  alDescargarImagenes: () => void;
  alDescargarExcel: () => void;
  alDescargarPlan: (plan: PublicacionPlaneada[]) => void;
  alDescargarPieza: (producto: ProductoExportable, formato: FormatoDePieza) => void;
  alDescargarCalendario: (ics: string) => void;
  armarPieza: (productoId: string, formato: FormatoDePieza) => Promise<Blob>;
  alAgregarProducto?: (nuevo: ProductoNuevo) => Promise<string | void>;
  /** Busca la foto de un producto nuevo con su nombre y su descripción. */
  buscarFotosParaNuevo?: (busqueda: BusquedaDeFotoNueva) => Promise<ResultadoDeFotosParaNuevo>;
  /** Crea una sección nueva al agregar un producto ("Otra…"). */
  crearSeccion?: (nombre: string) => Promise<CategoriaGuardada>;
  alEditarEtiqueta?: (productoId: string, etiqueta: EtiquetaDeProducto) => Promise<void>;
}) {
  const hoy = useMemo(() => new Date(), []);
  const semana = useMemo(() => semanaDeUso(negocio.id, lunesDe(hoy)), [negocio.id, hoy]);
  const [oferta, setOferta] = useState<OfertaGuardada | null>(() => leerOferta(negocio.id));
  const vigente = oferta && !ofertaVencida(oferta, hoy) && productos.some((p) => p.id === oferta.producto_id) ? oferta : null;
  const [abierto, setAbierto] = useState<'productos' | 'oferta' | 'plan' | null>(null);
  const [cambiando, setCambiando] = useState(false);

  const plan = useMemo(() => planDeLaSemana(exportable, {
    inicio: hoy,
    semana,
    oferta: vigente
      ? {
        producto_id: vigente.producto_id,
        precio_texto: textoDePrecio(vigente.precio, exportable.negocio.moneda),
        antes_texto: vigente.antes !== null && vigente.antes !== vigente.precio ? textoDePrecio(vigente.antes, exportable.negocio.moneda) : null,
      }
      : null,
  }), [exportable, hoy, semana, vigente]);

  const secciones = exportable.secciones.length;
  const cuantos = productos.length;
  const quiere = (e: EleccionDeEntregas['entregables'][number]) => entregas.entregables.includes(e);
  const imagenesElegidas = (['posts', 'historias', 'fichas'] as const).filter(quiere);
  const nombresDeImagenes: Record<(typeof imagenesElegidas)[number], string> = { posts: 'un post', historias: 'una historia', fichas: 'una ficha con detalles' };
  const unirConY = (partes: string[]) => (partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`);
  const { diseno, porPagina } = disenoDelCatalogo(estilo, entregas.diseno, entregas.paginas);
  const colores = useMemo(() => coloresDeMarca(exportable), [exportable]);
  const tarjetas = [
    quiere('pdf') && {
      clave: 'pdf' as ClaveDeIlustracion,
      titulo: 'Catálogo para WhatsApp',
      detalle: `Elige el diseño, míralo y descárgalo en PDF para mandar a tus clientes o imprimir. Ahora: ${diseno.nombre}, ${porPagina} por página.`,
      boton: 'Visualizar catálogo',
      armando: 'Descargando el catálogo…',
      alTocar: alVisualizarPdf,
    },
    imagenesElegidas.length > 0 && {
      clave: 'zip' as ClaveDeIlustracion,
      titulo: 'Imágenes para tus redes',
      detalle: `${unirConY(imagenesElegidas.map((e) => nombresDeImagenes[e])).replace(/^./, (l) => l.toUpperCase())} por producto, con tu logo, tus contactos y sus textos.`,
      boton: 'Descargar imágenes',
      armando: 'Armando las imágenes…',
      alTocar: alDescargarImagenes,
    },
    quiere('excel') && {
      clave: 'xlsx' as ClaveDeIlustracion,
      titulo: 'Lista en Excel',
      detalle: 'Nombre, precio y sección de cada producto, para tu inventario o tienda en línea.',
      boton: 'Descargar Excel',
      armando: 'Armando el Excel…',
      alTocar: alDescargarExcel,
    },
    quiere('plan') && {
      clave: 'plan-imagenes' as ClaveDeIlustracion,
      titulo: 'Plan de la semana',
      detalle: '7 publicaciones, una por día de esta semana, con su imagen y su texto. El plan de dos semanas está en el detalle de tus descargas.',
      boton: 'Descargar plan de la semana',
      armando: 'Armando el plan…',
      alTocar: () => alDescargarPlan(plan),
    },
  ].filter((t): t is Exclude<typeof t, false> => Boolean(t));
  const alternar = (que: NonNullable<typeof abierto>) => setAbierto((antes) => (antes === que ? null : que));

  return (
    <section aria-label="Tu catálogo" className="space-y-5">
      <div className="space-y-4 rounded-2xl bg-stone-900 p-5 text-white shadow-sm sm:p-7">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold sm:text-3xl">Tu catálogo está listo</h2>
          <p className="text-stone-300">
            {cuantos} {cuantos === 1 ? 'producto' : 'productos'} en {secciones} {secciones === 1 ? 'sección' : 'secciones'}, con tu marca. Llévatelo en un toque.
          </p>
        </div>
        <ul className={`grid gap-3 ${tarjetas.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : tarjetas.length === 3 ? 'md:grid-cols-3' : tarjetas.length === 2 ? 'md:grid-cols-2' : ''}`}>
          {tarjetas.map((t, i) => (
            <TarjetaDeEntrega
              key={t.clave}
              clave={t.clave}
              titulo={t.titulo}
              detalle={t.detalle}
              boton={t.boton}
              armando={t.armando}
              cargando={ocupado === t.clave}
              bloqueado={ocupado !== null}
              alTocar={t.alTocar}
              principal={i === 0}
            />
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-stone-300">Recibes: {entregas.entregables.map((e) => DATOS_DE_ENTREGABLE[e].titulo.replace(/^./, (l) => l.toLowerCase())).join(', ')}.</p>
          <button
            type="button"
            aria-expanded={cambiando}
            aria-controls="que-recibir"
            onClick={() => setCambiando((c) => !c)}
            className="min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/40 hover:bg-white/10"
          >
            {cambiando ? 'Listo' : 'Cambiar lo que recibo'}
          </button>
        </div>
        {cambiando && (
          <div id="que-recibir" className="rounded-xl bg-white p-4 text-stone-900">
            <p className="mb-3 font-semibold">¿Qué quieres que te entregue tu equipo?</p>
            <QueRecibir eleccion={entregas} alCambiar={alCambiarEntregas} rubro={exportable.negocio.rubro} estilo={estilo} colores={colores} conDiseno={false} />
          </div>
        )}
        <p className="flex items-start gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm text-stone-200">
          <span aria-hidden="true">★</span>
          <span>Tu equipo recuerda tu marca, tus colores y lo que aprobaste. Cuando vuelvas, solo cuéntale qué hay de nuevo.</span>
        </p>
      </div>

      <section aria-label="Qué hay de nuevo esta semana" className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-6">
        <div>
          <h2 className="text-xl font-semibold sm:text-2xl">¿Qué hay de nuevo esta semana?</h2>
          <p className="text-sm text-stone-600">Vuelve cuando quieras. Tu equipo actualiza el catálogo, las imágenes y el plan por ti.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <BotonSemanal activo={abierto === 'productos'} titulo="Tengo productos nuevos" detalle="Los sumamos al catálogo con su ficha y su imagen." alTocar={() => alternar('productos')} disabled={!alAgregarProducto} />
          <BotonSemanal activo={abierto === 'oferta'} titulo={vigente ? 'Tu oferta de la semana' : 'Quiero poner una oferta'} detalle={vigente ? `Hasta el domingo: ${productos.find((p) => p.id === vigente.producto_id)?.nombre ?? ''}.` : 'Eliges el producto y el precio; te damos la imagen y el texto.'} alTocar={() => alternar('oferta')} disabled={!alEditarEtiqueta} />
          <BotonSemanal activo={abierto === 'plan'} titulo="Ver mi plan de la semana" detalle="Siete publicaciones que cambian cada semana." alTocar={() => alternar('plan')} />
        </div>

        {abierto === 'productos' && alAgregarProducto && (
          <div id="agregar-producto" className="space-y-2">
            <AgregarProducto
              secciones={opcionesDeSeccion(categorias)}
              nombreDeSeccion={(c) => nombreCompleto(c, categorias)}
              vuelveARevision={false}
              alGuardar={async (nuevo) => {
                await alAgregarProducto(nuevo);
                setAbierto(null);
              }}
              alCerrar={() => setAbierto(null)}
              buscarFotos={buscarFotosParaNuevo}
              crearSeccion={crearSeccion}
            />
          </div>
        )}

        {abierto === 'oferta' && alEditarEtiqueta && (
          <OfertaDeLaSemana
            productos={productos}
            moneda={exportable.negocio.moneda}
            vigente={vigente}
            ocupado={ocupado}
            Pie={Pie}
            armarPieza={armarPieza}
            alDescargarPieza={alDescargarPieza}
            alPoner={async (productoId, precio) => {
              const original = negocio.productos.find((p) => p.id === productoId);
              const antes = vigente?.producto_id === productoId ? vigente.antes : original?.precio ?? null;
              await alEditarEtiqueta(productoId, { precio, insignia: 'Oferta' });
              const nueva = { producto_id: productoId, precio, antes, hasta: domingoDe(hoy) };
              guardarOferta(negocio.id, nueva);
              setOferta(nueva);
            }}
            alTerminar={async () => {
              if (!vigente) return;
              await alEditarEtiqueta(vigente.producto_id, { precio: vigente.antes, insignia: null });
              guardarOferta(negocio.id, null);
              setOferta(null);
            }}
          />
        )}

        {abierto === 'plan' && (
          <div className="space-y-3">
            <ol aria-label="Publicaciones de la semana" className="divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200">
              {plan.map((p) => (
                <li key={p.numero} className="grid gap-1 p-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
                  <p className="font-semibold capitalize text-stone-700">
                    {FECHA_CORTA.format(aFecha(p.fecha))}
                    <span className="block text-xs font-normal normal-case text-stone-500">{p.hora} · {p.formato === 'post' ? 'publicación' : 'historia'}</span>
                  </p>
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold">{p.titulo}</p>
                    <p className="line-clamp-2 text-stone-600">{p.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Boton cargando={ocupado === 'plan-imagenes'} disabled={ocupado !== null} onClick={() => alDescargarPlan(plan)}>
                {ocupado === 'plan-imagenes' ? 'Armando el plan…' : 'Descargar imágenes y textos'}
              </Boton>
              <Boton variante="secundario" disabled={ocupado !== null} onClick={() => alDescargarCalendario(calendarioDelPlan(plan, negocio.nombre))}>
                Recordármelo en mi calendario
              </Boton>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}

function TarjetaDeEntrega({ clave, titulo, detalle, boton, armando, cargando, bloqueado, alTocar, principal = false }: {
  clave: ClaveDeIlustracion;
  titulo: string;
  detalle: string;
  boton: string;
  armando: string;
  cargando: boolean;
  bloqueado: boolean;
  alTocar: () => void;
  principal?: boolean;
}) {
  return (
    <li className={`group flex flex-col gap-3 rounded-xl p-4 ${principal ? 'bg-white text-stone-900' : 'bg-white/10 text-white'}`}>
      <IlustracionDeEntrega clave={clave} />
      <div className="flex-1 space-y-1">
        <h3 className="text-lg font-semibold">{titulo}</h3>
        <p className={`text-sm ${principal ? 'text-stone-600' : 'text-stone-300'}`}>{detalle}</p>
      </div>
      <Boton tamano="lg" variante={principal ? 'principal' : 'claro'} cargando={cargando} disabled={bloqueado} onClick={alTocar} className="w-full">
        {cargando ? armando : boton}
      </Boton>
    </li>
  );
}

function BotonSemanal({ titulo, detalle, activo, alTocar, disabled }: { titulo: string; detalle: string; activo: boolean; alTocar: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-expanded={activo}
      disabled={disabled}
      onClick={alTocar}
      className={`min-h-11 rounded-xl p-3 text-left ring-1 transition disabled:opacity-50 ${activo ? 'bg-stone-900 text-white ring-stone-900' : 'bg-stone-50 text-stone-900 ring-stone-200 hover:bg-white'}`}
    >
      <span className="block font-semibold">{titulo}</span>
      <span className={`block text-sm ${activo ? 'text-stone-300' : 'text-stone-600'}`}>{detalle}</span>
    </button>
  );
}

/** La oferta de la semana: el dueño elige el producto y el precio, y se lleva la imagen y el texto listos. */
function OfertaDeLaSemana({ productos, moneda, vigente, ocupado, Pie, armarPieza, alDescargarPieza, alPoner, alTerminar }: {
  productos: ProductoExportable[];
  moneda: string;
  vigente: OfertaGuardada | null;
  ocupado: string | null;
  Pie: Pie;
  armarPieza: (productoId: string, formato: FormatoDePieza) => Promise<Blob>;
  alDescargarPieza: (producto: ProductoExportable, formato: FormatoDePieza) => void;
  alPoner: (productoId: string, precio: number) => Promise<void>;
  alTerminar: () => Promise<void>;
}) {
  const conPrecio = productos.filter((p) => p.tipo === 'producto' || p.precio !== null);
  const [productoId, setProductoId] = useState(vigente?.producto_id ?? conPrecio[0]?.id ?? '');
  const [precio, setPrecio] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const producto = vigente ? productos.find((p) => p.id === vigente.producto_id) : null;

  // La imagen de la oferta se arma de nuevo cuando cambia el precio.
  useEffect(() => {
    if (!producto || typeof URL.createObjectURL !== 'function') return;
    let url: string | null = null;
    let vigenteAun = true;
    armarPieza(producto.id, 'post').then((blob) => {
      if (!vigenteAun) return;
      url = URL.createObjectURL(blob);
      setVista(url);
    }).catch(() => setVista(null));
    return () => {
      vigenteAun = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [producto?.id, producto?.precio_texto]);

  async function poner(evento: FormEvent) {
    evento.preventDefault();
    const valor = leerPrecio(precio);
    if (!productoId) return setError('Elige un producto.');
    if (valor === null || Number.isNaN(valor) || valor <= 0) return setError('Escribe el precio de oferta, por ejemplo 39.90.');
    setGuardando(true);
    setError(null);
    try {
      await alPoner(productoId, valor);
      setPrecio('');
    } catch (e) {
      setError(`No se pudo poner la oferta: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  if (conPrecio.length === 0) return <p className="text-sm text-stone-600">Agrega un producto para ponerle una oferta.</p>;

  return (
    <div className="space-y-4 rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200">
      <form onSubmit={poner} className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end" noValidate>
        <label className="etiqueta">Producto en oferta
          <select className="campo" value={productoId} onChange={(e) => setProductoId(e.target.value)}>
            {conPrecio.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.precio_texto}</option>)}
          </select>
        </label>
        <label className="etiqueta">Precio de oferta
          <input className="campo" inputMode="decimal" placeholder={moneda === 'USD' ? 'US$ 9.90' : 'S/ 39.90'} value={precio} onChange={(e) => setPrecio(e.target.value)} />
        </label>
        <Boton type="submit" cargando={guardando}>{vigente ? 'Cambiar la oferta' : 'Poner la oferta'}</Boton>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-3">{error}</p>}
      </form>

      {vigente && producto && (
        <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <div className="overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
            {vista
              ? <img src={vista} alt={`Imagen de la oferta de ${producto.nombre}`} className="h-full w-full object-cover" />
              : <p className="p-4 text-sm text-stone-500">Preparando la imagen…</p>}
          </div>
          <div className="space-y-3">
            <p role="status" className="font-semibold">
              {producto.nombre} a {textoDePrecio(vigente.precio, moneda)}{vigente.antes !== null && vigente.antes !== vigente.precio ? ` (antes ${textoDePrecio(vigente.antes, moneda)})` : ''}, hasta el domingo.
            </p>
            <div className="flex flex-wrap gap-2">
              <Boton tamano="sm" cargando={ocupado === `pieza-${producto.id}-post`} disabled={ocupado !== null} onClick={() => alDescargarPieza(producto, 'post')}>Descargar publicación</Boton>
              <Boton tamano="sm" variante="secundario" cargando={ocupado === `pieza-${producto.id}-historia`} disabled={ocupado !== null} onClick={() => alDescargarPieza(producto, 'historia')}>Descargar historia</Boton>
              <Boton tamano="sm" variante="peligro" onClick={() => void alTerminar()}>Terminar la oferta</Boton>
            </div>
            <Pie titulo="Texto para tus redes y WhatsApp" texto={textoDeOferta(producto, {
              producto_id: producto.id,
              precio_texto: textoDePrecio(vigente.precio, moneda),
              antes_texto: vigente.antes !== null && vigente.antes !== vigente.precio ? textoDePrecio(vigente.antes, moneda) : null,
            })} />
            <p className="text-xs text-stone-500">El precio de oferta ya sale en tu catálogo y en tus imágenes. Al terminar la oferta vuelve el precio de antes.</p>
          </div>
        </div>
      )}
    </div>
  );
}
