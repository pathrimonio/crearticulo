import { Boton, Girando } from '../componentes/ui.tsx';
import { useLlegada } from '../componentes/llegada.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formaDeTarjeta, INSIGNIAS_SUGERIDAS, moverEnGrupo, type FormaDeTarjeta } from './mosaico.ts';
import {
  CARACTERISTICAS_MAXIMAS,
  CARACTERISTICAS_MINIMAS,
  datosPorConfirmar,
  FichaContenido,
  fichasEditables,
  imagenesEncontradasEditables,
  motivoDeEspera,
  ESTILO_DE_PRESENTACION,
  presentacionDe,
  puedeAgregarProductos,
  puedeExportar,
  type Ficha,
  type Marca,
  type ImagenEncontrada,
  type ResultadoDeBusqueda,
  type Presentacion,
} from '@crearticulo/agents';
import { formatearPrecio, numeroDeRevista } from '@crearticulo/templates';
import { FichaDeProducto, FotoDeFicha } from '../plantillas/Fichas.tsx';
import { AgregarProducto } from './AgregarProducto.tsx';
import { ImagenConGaleria } from '../componentes/GaleriaDeFicha.tsx';
import { SelectorDeSeccion } from '../componentes/SelectorDeSeccion.tsx';
import { ContenidoDelMosaico, ESQUINAS_DEL_MOSAICO } from '../plantillas/Mosaico.tsx';
import { LARGO_DE_INSIGNIA, type CategoriaGuardada, type EtiquetaDeProducto, type NegocioGuardado, type PiezaGuardada, type ProductoGuardado, type ProductoNuevo, type Servicio, type Situacion } from '../servicio/tipos.ts';

const ETIQUETA_DE_CAMPO: Record<string, string> = {
  nombre: 'Nombre',
  descripcion: 'Descripción',
  caracteristicas: 'Características',
};

/** Errores de la ficha en español, con el nombre del campo y no su ruta. */
function erroresDeFicha(error: import('zod').ZodError): string[] {
  return [...new Set(error.issues.map((i) => {
    const campo = ETIQUETA_DE_CAMPO[String(i.path[0])] ?? 'Ficha';
    return i.path[0] === 'caracteristicas' && typeof i.path[1] === 'number'
      ? `${campo} (línea ${i.path[1] + 1}): ${i.message}`
      : `${campo}: ${i.message}`;
  }))];
}

/** "Tortas › Heladas" para una subcategoría, o solo el nombre de la sección. */
export function nombreCompleto(categoria: CategoriaGuardada, categorias: CategoriaGuardada[]): string {
  const padre = categoria.padre_id ? categorias.find((c) => c.id === categoria.padre_id) : null;
  return padre ? `${padre.nombre} › ${categoria.nombre}` : categoria.nombre;
}

/** Secciones en orden y, dentro de cada una, sus subcategorías en orden. */
export function opcionesDeSeccion(categorias: CategoriaGuardada[]): CategoriaGuardada[] {
  const porOrden = (a: CategoriaGuardada, b: CategoriaGuardada) => a.orden - b.orden;
  const secciones = categorias.filter((c) => !c.padre_id).sort(porOrden);
  return secciones.flatMap((s) => [s, ...categorias.filter((c) => c.padre_id === s.id).sort(porOrden)]);
}

export function EditorDeFicha({ ficha, alGuardar, alCancelar, enfocar }: {
  ficha: Ficha;
  /** El campo que se abre listo para escribir (desde las capas del editor de imágenes). */
  enfocar?: 'nombre' | 'descripcion' | 'caracteristicas';
  alGuardar: (contenido: FichaContenido) => Promise<void>;
  alCancelar: () => void;
}) {
  const [nombre, setNombre] = useState(ficha.nombre);
  const [descripcion, setDescripcion] = useState(ficha.descripcion);
  const [caracteristicas, setCaracteristicas] = useState(ficha.caracteristicas.join('\n'));
  const [errores, setErrores] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function guardar(evento: React.FormEvent) {
    evento.preventDefault();
    const lectura = FichaContenido.safeParse({
      nombre,
      descripcion,
      caracteristicas: caracteristicas.split('\n').map((c) => c.trim()).filter(Boolean),
      no_confirmados: ficha.no_confirmados,
    });
    if (!lectura.success) return setErrores(erroresDeFicha(lectura.error));
    setErrores([]);
    setOcupado(true);
    try {
      await alGuardar(lectura.data);
    } catch (e) {
      setErrores([(e as Error).message]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="space-y-3" aria-label={`Editar la ficha de ${ficha.nombre}`}>
      <label className="block text-sm font-medium">
        Nombre en el catálogo
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus={enfocar === 'nombre'} className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1" />
      </label>
      <label className="block text-sm font-medium">
        Descripción
        <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={4} autoFocus={enfocar === 'descripcion'} className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1" />
      </label>
      <label className="block text-sm font-medium">
        Características (una por línea, de {CARACTERISTICAS_MINIMAS} a {CARACTERISTICAS_MAXIMAS})
        <textarea value={caracteristicas} onChange={(e) => setCaracteristicas(e.target.value)} rows={5} autoFocus={enfocar === 'caracteristicas'} className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1" />
      </label>
      {errores.length > 0 && (
        <ul role="alert" className="list-disc space-y-1 rounded-md bg-red-50 p-3 pl-6 text-sm text-red-800">
          {errores.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={ocupado} className="rounded-md bg-stone-900 px-3 py-2 text-sm font-semibold text-white">Guardar ficha</button>
        <button type="button" onClick={alCancelar} className="rounded-md px-3 py-2 text-sm font-semibold ring-1 ring-stone-300">Cancelar</button>
      </div>
    </form>
  );
}

/**
 * US-CRE-21: las fotos que encontró el Buscador para un producto de marca,
 * cada una con la página de donde salió. Ninguna se usa sin que el dueño la
 * elija.
 */
export function FotosDeLaMarca({ producto, imagenes, busqueda, editable, servicio, negocioId }: {
  producto: ProductoGuardado;
  imagenes: ImagenEncontrada[];
  busqueda: ResultadoDeBusqueda | undefined;
  editable: boolean;
  servicio: Servicio;
  negocioId: string;
}) {
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visibles = imagenes.filter((i) => i.estado !== 'descartada');

  async function decidir(imagen: ImagenEncontrada, decision: 'usar' | 'descartar') {
    setOcupada(imagen.id);
    setError(null);
    try {
      await servicio.decidirImagenEncontrada(negocioId, imagen.id, decision);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupada(null);
    }
  }

  return (
    <section aria-label={`Fotos de la marca de ${producto.nombre}`} className="space-y-2 rounded-md bg-sky-50 p-3 text-sm ring-1 ring-sky-200">
      <p className="font-semibold text-sky-900">Fotos y datos de la marca{producto.marca_modelo ? ` (${producto.marca_modelo})` : ''}</p>
      {(!busqueda || busqueda.estado === 'buscando') && <p className="text-sky-900">Buscando la página del producto…</p>}
      {busqueda?.estado === 'fallo' && <p className="text-sky-900">No pudimos buscar este producto. Su ficha se escribe con lo que nos contaste.</p>}
      {busqueda?.estado === 'listo' && busqueda.fuente && (
        <p className="text-sky-900">
          Datos tomados de{' '}
          <a href={busqueda.fuente.url} target="_blank" rel="noopener noreferrer" className="underline">{busqueda.fuente.dominio}</a>
          . Los marcamos en amarillo para que confirmes que son de tu modelo.
        </p>
      )}
      {busqueda?.estado === 'listo' && !busqueda.fuente && busqueda.motivo && <p className="text-sky-900">{busqueda.motivo}.</p>}

      {visibles.length > 0 && (
        <>
          {editable && !visibles.some((i) => i.estado === 'aprobada') && (
            <p className="text-sky-900">Elige la foto del producto que tienes: con ella diseñamos su imagen con los colores de tu marca.</p>
          )}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {visibles.map((imagen) => (
              <li key={imagen.id} className={`space-y-1 rounded-md bg-white p-2 ring-1 ${imagen.estado === 'aprobada' ? 'ring-2 ring-green-600' : 'ring-stone-200'}`}>
                <img
                  src={imagen.imagen_url}
                  alt={`Foto de ${producto.nombre} encontrada en ${imagen.dominio}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="aspect-square w-full rounded object-contain bg-stone-50"
                />
                <p className="text-xs text-stone-600">
                  De{' '}
                  <a href={imagen.pagina_url} target="_blank" rel="noopener noreferrer" className="underline">{imagen.dominio}</a>
                  {imagen.de_la_marca && <span className="ml-1 rounded bg-sky-100 px-1 text-sky-900">Sitio de la marca</span>}
                </p>
                {imagen.estado === 'aprobada' && <p className="text-xs font-semibold text-green-800">Usaremos esta foto</p>}
                {editable && (
                  <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap">
                    {imagen.estado !== 'aprobada' && (
                      <button type="button" disabled={ocupada !== null} onClick={() => void decidir(imagen, 'usar')} className="min-h-11 rounded bg-stone-900 px-3 py-2 text-sm font-semibold text-white sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs">
                        Usar esta foto
                      </button>
                    )}
                    <button type="button" disabled={ocupada !== null} onClick={() => void decidir(imagen, 'descartar')} className="min-h-11 rounded px-3 py-2 text-sm font-semibold ring-1 ring-stone-300 sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs">
                      Descartar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-stone-600">
            Estas fotos son de quien las publicó. Usa solo las de la marca de un producto que vendes; si tienes dudas, sube tu propia foto.
          </p>
        </>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
  );
}

function TarjetaDeFicha({ ficha, producto, pieza, moneda, tags, categorias, editable, servicio, negocioId, presentacion, antetitulo, numero, imagenes, busqueda, fotosEditables, marca, alQuitar, alEditarEnEditor }: {
  ficha: Ficha;
  /** Con el editor de imágenes disponible, "Editar ficha" lleva ahí, con la ficha a la vista y el formulario debajo. */
  alEditarEnEditor?: () => void;
  /** US-CRE-17: con el catálogo armado, el dueño puede sacar este producto de las descargas. */
  alQuitar?: () => Promise<void>;
  marca: Marca | null;
  producto: ProductoGuardado | undefined;
  pieza: PiezaGuardada | null;
  moneda: string;
  tags: string[];
  categorias: CategoriaGuardada[];
  editable: boolean;
  servicio: Servicio;
  negocioId: string;
  presentacion: Presentacion;
  antetitulo: string;
  numero: number;
  imagenes: ImagenEncontrada[];
  busqueda: ResultadoDeBusqueda | undefined;
  fotosEditables: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opciones = opcionesDeSeccion(categorias);

  async function hacer(accion: () => Promise<void>) {
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function confirmar(indice: number) {
    const { nombre, descripcion, caracteristicas, no_confirmados } = ficha;
    return hacer(() => servicio.editarFicha(negocioId, ficha.producto_id, {
      nombre, descripcion, caracteristicas, no_confirmados: no_confirmados.filter((_, i) => i !== indice),
    }));
  }

  const etiquetas = tags.length > 0 && (
    <ul aria-label="Tags" className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-xs opacity-70">
      {tags.map((t) => <li key={t}>#{t}</li>)}
    </ul>
  );
  const herramientas = ficha.no_confirmados.length > 0 || (editable && !editando) || (alQuitar && !editando) || error;

  return (
    <article aria-label={`Ficha de ${ficha.nombre}`} className="space-y-0">
      {editando ? (
        <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
          <EditorDeFicha
            ficha={ficha}
            alCancelar={() => setEditando(false)}
            alGuardar={async (contenido) => {
              await servicio.editarFicha(negocioId, ficha.producto_id, contenido);
              setEditando(false);
            }}
          />
        </div>
      ) : (
        <FichaDeProducto
          presentacion={presentacion}
          invertida={numero % 2 === 0}
          ficha={{
            nombre: ficha.nombre,
            descripcion: ficha.descripcion,
            caracteristicas: ficha.caracteristicas,
            precio: producto?.precio != null ? formatearPrecio(producto.precio, moneda) : 'Precio a consultar',
            servicio: producto?.tipo === 'servicio',
            antetitulo,
            numero,
          }}
          imagen={
            <ImagenConGaleria
              nombre={ficha.nombre}
              principalUrl={producto?.foto_url ?? null}
              galeria={producto?.galeria}
              principal={<FotoDeFicha nombre={ficha.nombre} fotoUrl={producto?.foto_url ?? null} composicion={pieza?.composicion ?? null} recorteUrl={pieza?.recorte_url ?? null} escenaUrl={pieza?.escena_url ?? null} marca={marca} />}
            />
          }
        >
          {etiquetas}
        </FichaDeProducto>
      )}

      {producto?.es_comercial && (
        <FotosDeLaMarca
          producto={producto}
          imagenes={imagenes}
          busqueda={busqueda}
          editable={fotosEditables}
          servicio={servicio}
          negocioId={negocioId}
        />
      )}

      {herramientas && (
        <div className="space-y-3 rounded-b-xl bg-white/90 p-3 text-sm ring-1 ring-stone-200">
          {ficha.no_confirmados.length > 0 && (
            <div role="note" aria-label="Por confirmar" className="rounded-md bg-amber-50 p-3 ring-1 ring-amber-300">
              <p className="font-semibold text-amber-900">Por confirmar: esto lo escribimos sin que tú lo dijeras</p>
              <ul className="mt-2 space-y-2">
                {ficha.no_confirmados.map((d, i) => (
                  <li key={`${d.dato}-${i}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span><mark className="bg-amber-200 px-1">{d.dato}</mark> <span className="text-amber-900">· {d.motivo}</span></span>
                    {editable && (
                      <button type="button" onClick={() => void confirmar(i)} className="min-h-11 rounded-md bg-white px-3 py-2 text-sm font-semibold ring-1 ring-amber-400 sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs">
                        Es correcto
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {editable && <p className="mt-2 text-xs text-amber-900">Si algo no es así, edita la ficha y corrígelo.</p>}
            </div>
          )}

          {editable && !editando && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => (alEditarEnEditor ? alEditarEnEditor() : setEditando(true))} className="rounded-md bg-white px-3 py-1.5 font-semibold ring-1 ring-stone-300">Editar ficha</button>
<SelectorDeSeccion
                valor={ficha.categoria_id ?? null}
                opciones={opciones}
                nombreDe={(c) => nombreCompleto(c, categorias)}
                alMover={(categoriaId) => servicio.moverProducto(negocioId, ficha.producto_id, categoriaId)}
                alCrear={async (nombre) => {
                  const seccion = await servicio.crearSeccion(negocioId, nombre);
                  await servicio.moverProducto(negocioId, ficha.producto_id, seccion.id);
                }}
              />
              {ficha.origen === 'manual' && <span className="text-xs text-stone-500">Editada por ti (versión {ficha.version})</span>}
              {alQuitar && (
                <button type="button" onClick={() => void hacer(alQuitar)} className="ml-auto rounded-md px-3 py-1.5 font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
                  Quitar del catálogo
                </button>
              )}
            </div>
          )}
          {error && <p role="alert" className="text-red-700">{error}</p>}
        </div>
      )}
    </article>
  );
}

/** El título de una sección, con el aire de la presentación elegida. */
function TituloDeSeccion({ nombre, total, numero, presentacion }: { nombre: string; total: number; numero: number; presentacion: Presentacion }) {
  const cantidad = <span className="text-sm font-normal opacity-60">({total})</span>;
  if (presentacion.estilo === 'editorial') {
    return (
      <h3 className="flex items-end gap-4 border-b-2 pb-2 text-3xl font-bold leading-none sm:text-4xl" style={{ borderColor: 'var(--color-acento)' }}>
        <span aria-hidden="true" className="text-5xl sm:text-6xl" style={{ color: 'var(--color-primario-legible)' }}>{numeroDeRevista(numero)}</span>
        <span>{nombre} {cantidad}</span>
      </h3>
    );
  }
  if (presentacion.estilo === 'tecnico') {
    return (
      <h3 className="px-3 py-2 text-lg font-bold uppercase tracking-[0.15em]" style={{ background: 'var(--color-primario)', color: 'var(--color-sobre-primario)' }}>
        {numeroDeRevista(numero)} · {nombre} <span className="text-sm font-normal opacity-80">({total})</span>
      </h3>
    );
  }
  return (
    <h3 className="text-2xl font-bold">
      <span className="border-b-4 pb-0.5" style={{ borderColor: 'var(--color-acento)' }}>{nombre}</span> {cantidad}
    </h3>
  );
}

/** El botón para devolver al catálogo un producto quitado, con su propio error. */
function VolverAAgregar({ alVolver }: { alVolver: () => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
      <Boton variante="secundario" tamano="sm" cargando={ocupado} onClick={() => {
        setOcupado(true);
        setError(null);
        void alVolver().catch((e: Error) => setError(e.message)).finally(() => setOcupado(false));
      }}>
        Volver a agregar
      </Boton>
    </span>
  );
}

const ESQUINAS = ESQUINAS_DEL_MOSAICO;

const CLASES_DE_FORMA: Record<FormaDeTarjeta, string> = { alta: 'row-span-2', baja: '', ancha: 'col-span-2 row-span-2' };

/** Un producto o servicio en el mosaico: su foto de lado a lado y el nombre sobre un vidrio esmerilado con los colores de la marca. */
function TarjetaDelMosaico({ nombre, precio, insignia, imagen, forma, esquinas, porConfirmar, alAbrir }: {
  nombre: string;
  precio: string;
  insignia?: string | null;
  imagen: ReactNode;
  forma: FormaDeTarjeta;
  esquinas: Presentacion['esquinas'];
  porConfirmar: number;
  alAbrir: () => void;
}) {
  // Una ficha que el Redactor termina mientras el dueño mira aparece con un fundido corto.
  const llegada = useLlegada();
  return (
    <li className={`${CLASES_DE_FORMA[forma]} ${llegada.className}`} onAnimationEnd={(e) => { if (e.target === e.currentTarget) llegada.onAnimationEnd(); }}>
      <button
        type="button"
        onClick={alAbrir}
        aria-haspopup="dialog"
        aria-label={`Ver la ficha de ${nombre}`}
        className={`group relative block h-full w-full overflow-hidden text-left shadow-sm ring-1 ring-black/5 transition-shadow hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${ESQUINAS[esquinas]}`}
        style={{ background: 'var(--color-secundario)', outlineColor: 'var(--color-primario)' }}
      >
        <ContenidoDelMosaico nombre={nombre} precio={precio} insignia={insignia} imagen={imagen} esquinas={esquinas} porConfirmar={porConfirmar} conZoom />
      </button>
    </li>
  );
}

/** La ficha completa de un producto, en una hoja que sube desde abajo en el celular y en una ventana al centro en pantallas grandes. */
function HojaDeFicha({ nombre, alCerrar, children }: { nombre: string; alCerrar: () => void; children: ReactNode }) {
  const hoja = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = hoja.current;
    // Al desmontarse, el diálogo sale de la página y con él la capa modal: no hace falta cerrarlo a mano.
    if (dialogo && !dialogo.open) dialogo.showModal?.();
  }, []);
  return (
    <dialog
      ref={hoja}
      aria-label={`Ficha completa de ${nombre}`}
      onClose={alCerrar}
      // Un toque fuera de la hoja la cierra.
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="hoja-animada fixed inset-x-0 bottom-0 top-auto m-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl p-0 shadow-2xl backdrop:bg-stone-950/60 backdrop:backdrop-blur-sm sm:inset-0 sm:m-auto sm:max-h-[90dvh] sm:max-w-3xl sm:rounded-3xl"
      style={{ background: 'var(--color-fondo)', color: 'var(--color-texto)' }}
    >
      <div className="flex max-h-[92dvh] flex-col sm:max-h-[90dvh]">
        <div className="flex items-center justify-between gap-3 border-b border-black/5 px-4 py-2 sm:px-5">
          <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-black/15 sm:hidden" />
          <button
            type="button"
            onClick={() => hoja.current?.close()}
            className="absolute right-3 top-2 inline-flex min-h-[2.75rem] items-center gap-1 rounded-full px-3 text-sm font-semibold hover:bg-black/5 sm:static sm:ml-auto"
          >
            Cerrar <span aria-hidden="true">✕</span>
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-3 pb-6 sm:p-5">{children}</div>
      </div>
    </dialog>
  );
}

/**
 * HU06 y N1: el catálogo ordenado en secciones, con la ficha de cada producto.
 * El dueño puede editar una ficha, confirmar lo que el Redactor marcó como no
 * confirmado y mover un producto de sección.
 */
export function Catalogo({ servicio, negocio, situacion, alCambiarEstado, alOrdenar, alEditarEtiqueta, alAgregarProducto, alEditarFichaEnEditor }: {
  servicio: Servicio;
  /** Lleva al editor de imágenes de ese producto, en "Ficha del catálogo", con el formulario abierto. */
  alEditarFichaEnEditor?: (productoId: string) => void;
  negocio: NegocioGuardado;
  situacion: Situacion;
  /** US-CRE-17: quitar un producto del catálogo o volver a agregarlo. */
  alCambiarEstado?: (productoId: string, estado: 'activo' | 'retirado') => Promise<void>;
  /** Guarda el orden nuevo de todos los productos. */
  alOrdenar?: (productoIds: string[]) => Promise<void>;
  /** Guarda el precio y la insignia de un producto. */
  alEditarEtiqueta?: (productoId: string, etiqueta: EtiquetaDeProducto) => Promise<void>;
  /** Registra un producto o servicio nuevo, que sigue el camino de los demás. */
  alAgregarProducto?: (nuevo: ProductoNuevo) => Promise<string | void>;
}) {
  const { ejecucion } = situacion;
  // Las fichas de los productos que el dueño quitó no se muestran: se guardan para cuando los vuelva a agregar.
  const catalogo = { ...situacion.catalogo, fichas: situacion.catalogo.fichas.filter((f) => negocio.productos.some((p) => p.id === f.producto_id)) };
  const retirados = negocio.retirados ?? [];
  const sePuedeQuitar = Boolean(alCambiarEstado) && puedeExportar(ejecucion) && negocio.productos.length > 1;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // El producto cuya ficha completa está abierta.
  const [abierta, setAbierta] = useState<string | null>(null);
  // Ordenar los productos y editar sus etiquetas (nombre, precio e insignia).
  const [ordenando, setOrdenando] = useState(false);
  const [avisoDeOrden, setAvisoDeOrden] = useState<string | null>(null);
  const sePuedeOrdenar = Boolean(alOrdenar && alEditarEtiqueta) && catalogo.fichas.length > 0;
  // Registrar productos nuevos: desde las fichas, también con el catálogo armado.
  const [agregando, setAgregando] = useState(false);
  const [avisoDeAgregado, setAvisoDeAgregado] = useState<string | null>(null);
  const sePuedeAgregar = Boolean(alAgregarProducto) && puedeAgregarProductos(ejecucion);
  async function agregar(nuevo: ProductoNuevo) {
    const aviso = await alAgregarProducto!(nuevo);
    setAgregando(false);
    setOrdenando(false);
    setAvisoDeAgregado(aviso || `Agregaste ${nuevo.nombre}. Estamos escribiendo su ficha y luego preparamos su imagen.`);
  }
  const editable = fichasEditables(ejecucion);
  const esperaRevision = motivoDeEspera(ejecucion) === 'revisar_fichas';
  const porConfirmar = datosPorConfirmar(catalogo.fichas).reduce((total, f) => total + f.datos.length, 0);
  const productoDe = (id: string) => negocio.productos.find((p) => p.id === id);
  const piezaDe = (id: string) => situacion.piezas.find((p) => p.producto_id === id) ?? null;
  // La presentación de las fichas la decidió el Estratega según el rubro.
  const marca = situacion.marcas.find((m) => m.estado === 'aprobada') ?? null;
  const presentacion = presentacionDe(marca ?? {}, negocio.rubro);
  const antetituloDe = (ficha: Ficha) => {
    const categoria = catalogo.categorias.find((c) => c.id === ficha.categoria_id);
    return categoria ? nombreCompleto(categoria, catalogo.categorias) : negocio.rubro;
  };
  const ordenDe = (id: string) => negocio.productos.findIndex((p) => p.id === id);

  const secciones = catalogo.categorias.filter((c) => !c.padre_id).sort((a, b) => a.orden - b.orden);
  const seccionDe = (ficha: Ficha) => {
    const categoria = catalogo.categorias.find((c) => c.id === ficha.categoria_id);
    return categoria?.padre_id ?? categoria?.id ?? null;
  };
  const sinSeccion = catalogo.fichas.filter((f) => !secciones.some((s) => s.id === seccionDe(f)));
  const sinFicha = negocio.productos.filter((p) => !catalogo.fichas.some((f) => f.producto_id === p.id));

  async function seguir() {
    setOcupado(true);
    setError(null);
    try {
      await servicio.fichasRevisadas(negocio.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const tarjeta = (ficha: Ficha) => (
    <TarjetaDeFicha
      key={ficha.producto_id}
      ficha={ficha}
      producto={productoDe(ficha.producto_id)}
      pieza={piezaDe(ficha.producto_id)}
      presentacion={presentacion}
      antetitulo={antetituloDe(ficha)}
      numero={ordenDe(ficha.producto_id) + 1}
      moneda={negocio.moneda}
      tags={catalogo.tags[ficha.producto_id] ?? []}
      categorias={catalogo.categorias}
      editable={editable}
      servicio={servicio}
      negocioId={negocio.id}
      imagenes={situacion.imagenes_encontradas.filter((i) => i.producto_id === ficha.producto_id)}
      busqueda={situacion.busquedas[ficha.producto_id]}
      fotosEditables={imagenesEncontradasEditables(ejecucion)}
      marca={marca}
      alQuitar={sePuedeQuitar ? () => alCambiarEstado!(ficha.producto_id, 'retirado') : undefined}
      alEditarEnEditor={alEditarFichaEnEditor ? () => {
        // La hoja se cierra y el dueño sigue en el editor, con la ficha a la vista.
        setAbierta(null);
        alEditarFichaEnEditor(ficha.producto_id);
      } : undefined}
    />
  );
  async function mover(grupo: Ficha[], desde: number, hasta: number) {
    if (!alOrdenar) return;
    const nombre = grupo[desde]?.nombre ?? '';
    setError(null);
    try {
      await alOrdenar(moverEnGrupo(negocio.productos.map((p) => p.id), grupo.map((f) => f.producto_id), desde, hasta));
      setAvisoDeOrden(`Moviste ${nombre} al lugar ${hasta + 1}. El orden se usa en el catálogo, el PDF y las descargas.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function guardarEtiqueta(ficha: Ficha, cambio: { nombre: string; precio: number | null; insignia: string | null }) {
    const nombre = cambio.nombre.trim();
    if (editable && nombre && nombre !== ficha.nombre) {
      const { descripcion, caracteristicas, no_confirmados } = ficha;
      await servicio.editarFicha(negocio.id, ficha.producto_id, { nombre, descripcion, caracteristicas, no_confirmados });
    }
    await alEditarEtiqueta!(ficha.producto_id, { precio: cambio.precio, insignia: cambio.insignia?.trim().slice(0, LARGO_DE_INSIGNIA) || null });
  }
  const mosaico = (fichas: Ficha[]) => ordenando ? (
    <ListaParaOrdenar
      fichas={fichas}
      productoDe={productoDe}
      moneda={negocio.moneda}
      nombreEditable={editable}
      alMover={(desde, hasta) => void mover(fichas, desde, hasta)}
      alGuardar={guardarEtiqueta}
    />
  ) : (
    <ul className="grid grid-flow-row-dense auto-rows-[9.5rem] grid-cols-2 gap-2 min-[400px]:auto-rows-[10.5rem] sm:auto-rows-[12rem] sm:gap-3 md:grid-cols-3 xl:auto-rows-[14rem] xl:grid-cols-4">
      {fichas.map((ficha, i) => {
        const producto = productoDe(ficha.producto_id);
        const pieza = piezaDe(ficha.producto_id);
        return (
          <TarjetaDelMosaico
            key={ficha.producto_id}
            nombre={ficha.nombre}
            precio={producto?.precio != null ? formatearPrecio(producto.precio, negocio.moneda) : 'Precio a consultar'}
            insignia={producto?.insignia}
            forma={formaDeTarjeta(i, fichas.length)}
            esquinas={presentacion.esquinas}
            porConfirmar={ficha.no_confirmados.length}
            alAbrir={() => setAbierta(ficha.producto_id)}
            imagen={<FotoDeFicha nombre={ficha.nombre} fotoUrl={producto?.foto_url ?? null} composicion={pieza?.composicion ?? null} recorteUrl={pieza?.recorte_url ?? null} escenaUrl={pieza?.escena_url ?? null} marca={marca} tamanoDeInicial={formaDeTarjeta(i, fichas.length) === 'baja' ? 'text-[3.5rem] sm:text-[5rem]' : 'text-[5rem] sm:text-[7rem]'} />}
          />
        );
      })}
    </ul>
  );
  const fichaAbierta = catalogo.fichas.find((f) => f.producto_id === abierta);
  // Un enlace a "#ficha-<producto>" (por ejemplo, desde la revisión antes de compartir) abre esa ficha.
  useEffect(() => {
    const alCambiarDireccion = () => {
      const pedida = /^#ficha-(.+)$/.exec(window.location.hash)?.[1];
      if (!pedida) return;
      setAbierta(decodeURIComponent(pedida));
      // Se limpia después, para que el panel también lea el enlace y abra la pestaña del catálogo.
      setTimeout(() => history.replaceState(null, '', window.location.pathname + window.location.search), 0);
    };
    window.addEventListener('hashchange', alCambiarDireccion);
    return () => window.removeEventListener('hashchange', alCambiarDireccion);
  }, []);
  // Si la ficha abierta sale del catálogo (por ejemplo, al quitarla), la hoja se cierra y no vuelve a abrirse sola.
  useEffect(() => {
    if (abierta && !fichaAbierta) setAbierta(null);
  }, [abierta, fichaAbierta]);
  const enOrden = (fichas: Ficha[]) => [...fichas].sort((a, b) => ordenDe(a.producto_id) - ordenDe(b.producto_id));

  if (secciones.length === 0 && catalogo.fichas.length === 0) {
    return (
      <section aria-label="Catálogo" className="space-y-3 rounded-2xl bg-white p-5 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-6">
        <h2 className="text-xl font-semibold">Tu catálogo</h2>
        <div aria-hidden="true" className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
              <div className="aspect-[4/3] animate-pulse rounded-lg bg-stone-200" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-stone-200" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-stone-200" />
            </div>
          ))}
        </div>
        <p className="text-stone-600">Tu equipo está ordenando tus productos en secciones. Las fichas aparecen aquí a medida que se escriben.</p>
      </section>
    );
  }

  return (
    <section aria-label="Catálogo" className="space-y-8">
      <header className="space-y-2">
        <h2 className="text-3xl font-bold">Tu catálogo</h2>
        <p className="text-stone-600">
          {secciones.length} {secciones.length === 1 ? 'sección' : 'secciones'} · {catalogo.fichas.length} de {negocio.productos.length} fichas escritas
        </p>
        {porConfirmar > 0 && (
          <p className="text-sm text-amber-900">
            {porConfirmar === 1 ? 'Marcamos en amarillo 1 dato que escribimos' : `Marcamos en amarillo ${porConfirmar} datos que escribimos`} sin que tú lo dijeras. Abre la ficha para confirmarlo o corregirlo.
          </p>
        )}
        <p className="text-sm text-stone-600">
          <span className="font-semibold text-stone-800">Presentación {ESTILO_DE_PRESENTACION[presentacion.estilo].nombre.toLowerCase()}.</span> {presentacion.motivo}
        </p>
        {(sePuedeOrdenar || sePuedeAgregar) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {sePuedeAgregar && (
              <Boton tamano="sm" variante={agregando ? 'principal' : 'secundario'} aria-expanded={agregando} aria-controls="agregar-producto"
                icono={<span aria-hidden="true" className="text-base leading-none">+</span>}
                onClick={() => { setAgregando(!agregando); setAvisoDeAgregado(null); }}>
                Agregar producto
              </Boton>
            )}
            {sePuedeOrdenar && (
              <Boton tamano="sm" variante={ordenando ? 'principal' : 'secundario'} aria-pressed={ordenando}
                onClick={() => { setOrdenando(!ordenando); setAvisoDeOrden(null); }}>
                {ordenando ? 'Listo, ver el catálogo' : 'Ordenar y editar etiquetas'}
              </Boton>
            )}
            {ordenando && <span className="text-xs text-stone-500">Arrastra para ordenar o usa las flechas. Cada cambio se guarda al momento.</span>}
          </div>
        )}
        {avisoDeAgregado && <p role="status" className="text-sm text-emerald-800">{avisoDeAgregado}</p>}
        {ordenando && avisoDeOrden && <p role="status" className="text-sm text-emerald-800">{avisoDeOrden}</p>}
        {ordenando && error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </header>

      {agregando && sePuedeAgregar && (
        <div id="agregar-producto">
          <AgregarProducto
            secciones={opcionesDeSeccion(catalogo.categorias)}
            nombreDeSeccion={(c) => nombreCompleto(c, catalogo.categorias)}
            vuelveARevision={puedeExportar(ejecucion)}
            alGuardar={agregar}
            alCerrar={() => setAgregando(false)}
            buscarFotos={(busqueda) => servicio.buscarFotosParaNuevo(negocio.id, busqueda)}
            crearSeccion={(nombre) => servicio.crearSeccion(negocio.id, nombre)}
          />
        </div>
      )}

      {esperaRevision && !agregando && (
        <div className="sticky bottom-3 z-10 space-y-3 rounded-2xl bg-stone-900 p-4 text-white shadow-xl sm:p-5">
          <p className="font-semibold">Las fichas están listas para que las revises.</p>
          <p className="text-sm text-stone-200">
            {porConfirmar > 0
              ? `${porConfirmar === 1 ? 'Queda 1 dato por confirmar, resaltado' : `Quedan ${porConfirmar} datos por confirmar, resaltados`} en amarillo. Puedes seguir y revisarlos después: ninguno se publica sin avisarte.`
              : 'Ya confirmaste todo lo que escribimos por nuestra cuenta.'}
          </p>
          <Boton variante="claro" cargando={ocupado} onClick={() => void seguir()}>
            Seguir con las imágenes
          </Boton>
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        </div>
      )}

      {secciones.map((seccion, indice) => {
        const subcategorias = catalogo.categorias.filter((c) => c.padre_id === seccion.id).sort((a, b) => a.orden - b.orden);
        const propias = enOrden(catalogo.fichas.filter((f) => f.categoria_id === seccion.id));
        const total = catalogo.fichas.filter((f) => seccionDe(f) === seccion.id).length;
        return (
          <section key={seccion.id} aria-label={`Sección ${seccion.nombre}`} className={presentacion.densidad === 'compacta' ? 'space-y-4' : 'space-y-6'}>
            <TituloDeSeccion nombre={seccion.nombre} total={total} numero={indice + 1} presentacion={presentacion} />
            {propias.length > 0 && mosaico(propias)}
            {subcategorias.map((sub) => {
              const fichas = enOrden(catalogo.fichas.filter((f) => f.categoria_id === sub.id));
              if (fichas.length === 0) return null;
              return (
                <div key={sub.id} className="space-y-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] opacity-70">{sub.nombre}</p>
                  {mosaico(fichas)}
                </div>
              );
            })}
            {total === 0 && <p className="text-sm text-stone-500">Todavía no hay fichas en esta sección.</p>}
          </section>
        );
      })}

      {sinSeccion.length > 0 && (
        <section aria-label="Sin sección" className="space-y-3">
          <h3 className="border-b border-stone-200 pb-1 text-xl font-semibold">Sin sección</h3>
          {mosaico(enOrden(sinSeccion))}
        </section>
      )}

      {retirados.length > 0 && alCambiarEstado && (
        <section aria-label="Quitaste del catálogo" className="space-y-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-black/10 sm:p-5">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">Quitaste del catálogo</h3>
            <p className="text-stone-600">No salen en el PDF, las imágenes, la lista ni el plan de difusión. Sus fichas quedan guardadas por si los vuelves a agregar.</p>
          </div>
          <ul className="divide-y divide-stone-100">
            {retirados.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{p.nombre}</span>
                <VolverAAgregar alVolver={() => alCambiarEstado(p.id, 'activo')} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {fichaAbierta && (
        <HojaDeFicha key={fichaAbierta.producto_id} nombre={fichaAbierta.nombre} alCerrar={() => setAbierta(null)}>
          {tarjeta(fichaAbierta)}
        </HojaDeFicha>
      )}

      {sinFicha.length > 0 && (
        <section aria-label="Fichas en camino" className="rounded-2xl bg-white/80 p-4 text-sm text-stone-600 ring-1 ring-black/10">
          <p className="flex items-center gap-2 font-semibold text-stone-800"><Girando /> Escribiendo la ficha de:</p>
          <ul className="mt-1 list-disc pl-5">{sinFicha.map((p) => <li key={p.id}>{p.nombre}</li>)}</ul>
        </section>
      )}
    </section>
  );
}

/**
 * El modo de ordenar del catálogo: una fila por producto, con una manija para
 * arrastrar en pantallas grandes y flechas para subir y bajar en el celular.
 * Cada fila abre su etiqueta para cambiar el nombre, el precio y la insignia.
 */
function ListaParaOrdenar({ fichas, productoDe, moneda, nombreEditable, alMover, alGuardar }: {
  fichas: Ficha[];
  productoDe: (id: string) => ProductoGuardado | undefined;
  moneda: string;
  nombreEditable: boolean;
  alMover: (desde: number, hasta: number) => void;
  alGuardar: (ficha: Ficha, cambio: { nombre: string; precio: number | null; insignia: string | null }) => Promise<void>;
}) {
  const [arrastrado, setArrastrado] = useState<number | null>(null);
  const [encima, setEncima] = useState<number | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  return (
    <ol className="space-y-2" aria-label="Productos en orden">
      {fichas.map((ficha, i) => {
        const producto = productoDe(ficha.producto_id);
        return (
          <li
            key={ficha.producto_id}
            onDragOver={(e) => { if (arrastrado !== null) { e.preventDefault(); setEncima(i); } }}
            onDragLeave={() => setEncima((antes) => (antes === i ? null : antes))}
            onDrop={(e) => {
              e.preventDefault();
              if (arrastrado !== null) alMover(arrastrado, i);
              setArrastrado(null);
              setEncima(null);
            }}
            className={`rounded-xl bg-white text-stone-900 ring-1 transition-shadow ${encima === i && arrastrado !== i ? 'ring-2 ring-sky-500' : 'ring-stone-200'} ${arrastrado === i ? 'opacity-50' : ''}`}
          >
            <div className="flex items-center gap-2 p-2 sm:gap-3">
              <span
                draggable
                onDragStart={(e) => { setArrastrado(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ficha.producto_id); }}
                onDragEnd={() => { setArrastrado(null); setEncima(null); }}
                title="Arrastra para cambiar el orden"
                aria-hidden="true"
                className="hidden cursor-grab select-none px-1 text-lg text-stone-400 active:cursor-grabbing sm:block"
              >
                ⋮⋮
              </span>
              <span className="w-6 text-center text-sm font-semibold tabular-nums text-stone-500">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{ficha.nombre}</span>
                <span className="block truncate text-xs text-stone-500">
                  {producto?.precio != null ? formatearPrecio(producto.precio, moneda) : 'Precio a consultar'}
                  {producto?.insignia ? ` · ${producto.insignia}` : ''}
                </span>
              </span>
              <button type="button" disabled={i === 0} onClick={() => alMover(i, i - 1)} aria-label={`Subir ${ficha.nombre}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full ring-1 ring-stone-300 hover:bg-stone-100 disabled:opacity-30">↑</button>
              <button type="button" disabled={i === fichas.length - 1} onClick={() => alMover(i, i + 1)} aria-label={`Bajar ${ficha.nombre}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full ring-1 ring-stone-300 hover:bg-stone-100 disabled:opacity-30">↓</button>
              <button type="button" onClick={() => setAbierta(abierta === ficha.producto_id ? null : ficha.producto_id)}
                aria-expanded={abierta === ficha.producto_id} aria-label={`Editar la etiqueta de ${ficha.nombre}`}
                className="rounded-full px-3 py-2 text-sm font-medium ring-1 ring-stone-300 hover:bg-stone-100">
                Etiqueta
              </button>
            </div>
            {abierta === ficha.producto_id && (
              <EditorDeEtiqueta
                ficha={ficha}
                producto={producto}
                nombreEditable={nombreEditable}
                alCancelar={() => setAbierta(null)}
                alGuardar={async (cambio) => { await alGuardar(ficha, cambio); setAbierta(null); }}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function EditorDeEtiqueta({ ficha, producto, nombreEditable, alGuardar, alCancelar }: {
  ficha: Ficha;
  producto: ProductoGuardado | undefined;
  nombreEditable: boolean;
  alGuardar: (cambio: { nombre: string; precio: number | null; insignia: string | null }) => Promise<void>;
  alCancelar: () => void;
}) {
  const [nombre, setNombre] = useState(ficha.nombre);
  const [precio, setPrecio] = useState(producto?.precio != null ? String(producto.precio) : '');
  const [insignia, setInsignia] = useState(producto?.insignia ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function guardar() {
    const texto = precio.trim().replace(',', '.');
    const numero = texto === '' ? null : Number(texto);
    if (numero !== null && (!Number.isFinite(numero) || numero < 0)) {
      setError('Escribe el precio con números, por ejemplo 45.90, o déjalo vacío para "Precio a consultar".');
      return;
    }
    if (nombreEditable && nombre.trim().length < 2) {
      setError('El nombre necesita al menos 2 letras.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await alGuardar({ nombre, precio: numero, insignia: insignia.trim() || null });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }
  return (
    <form className="space-y-3 border-t border-stone-100 p-3" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Nombre</span>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} disabled={!nombreEditable} maxLength={80}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 disabled:bg-stone-100 disabled:text-stone-500" />
        {!nombreEditable && <span className="block text-xs text-stone-500">El nombre se puede cambiar cuando las fichas están listas.</span>}
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Precio</span>
        <input value={precio} onChange={(e) => setPrecio(e.target.value)} inputMode="decimal" placeholder="Vacío: Precio a consultar"
          className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      </label>
      <div className="space-y-1 text-sm">
        <label className="block space-y-1">
          <span className="font-medium">Insignia</span>
          <input value={insignia} onChange={(e) => setInsignia(e.target.value.slice(0, LARGO_DE_INSIGNIA))} maxLength={LARGO_DE_INSIGNIA} placeholder="Por ejemplo: Nuevo"
            className="w-full rounded-lg border border-stone-300 px-3 py-2" />
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Insignias sugeridas">
          {INSIGNIAS_SUGERIDAS.map((s) => (
            <button key={s} type="button" aria-pressed={insignia === s} onClick={() => setInsignia(insignia === s ? '' : s)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${insignia === s ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white ring-stone-300 hover:bg-stone-100'}`}>
              {s}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Boton tamano="sm" type="submit" cargando={guardando}>Guardar etiqueta</Boton>
        <Boton tamano="sm" variante="fantasma" onClick={alCancelar}>Cancelar</Boton>
      </div>
    </form>
  );
}
