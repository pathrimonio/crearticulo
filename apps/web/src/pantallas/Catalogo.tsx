import { Boton, Girando } from '../componentes/ui.tsx';
import { useState } from 'react';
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
  puedeExportar,
  type Ficha,
  type Marca,
  type ImagenEncontrada,
  type ResultadoDeBusqueda,
  type Presentacion,
} from '@crearticulo/agents';
import { formatearPrecio, numeroDeRevista } from '@crearticulo/templates';
import { FichaDeProducto, FotoDeFicha } from '../plantillas/Fichas.tsx';
import type { CategoriaGuardada, NegocioGuardado, PiezaGuardada, ProductoGuardado, Servicio, Situacion } from '../servicio/tipos.ts';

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
function opcionesDeSeccion(categorias: CategoriaGuardada[]): CategoriaGuardada[] {
  const porOrden = (a: CategoriaGuardada, b: CategoriaGuardada) => a.orden - b.orden;
  const secciones = categorias.filter((c) => !c.padre_id).sort(porOrden);
  return secciones.flatMap((s) => [s, ...categorias.filter((c) => c.padre_id === s.id).sort(porOrden)]);
}

function EditorDeFicha({ ficha, alGuardar, alCancelar }: {
  ficha: Ficha;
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
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1" />
      </label>
      <label className="block text-sm font-medium">
        Descripción
        <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={4} className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1" />
      </label>
      <label className="block text-sm font-medium">
        Características (una por línea, de {CARACTERISTICAS_MINIMAS} a {CARACTERISTICAS_MAXIMAS})
        <textarea value={caracteristicas} onChange={(e) => setCaracteristicas(e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1" />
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
                  <div className="flex gap-1">
                    {imagen.estado !== 'aprobada' && (
                      <button type="button" disabled={ocupada !== null} onClick={() => void decidir(imagen, 'usar')} className="rounded bg-stone-900 px-2 py-1 text-xs font-semibold text-white">
                        Usar esta foto
                      </button>
                    )}
                    <button type="button" disabled={ocupada !== null} onClick={() => void decidir(imagen, 'descartar')} className="rounded px-2 py-1 text-xs font-semibold ring-1 ring-stone-300">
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

function TarjetaDeFicha({ ficha, producto, pieza, moneda, tags, categorias, editable, servicio, negocioId, presentacion, antetitulo, numero, imagenes, busqueda, fotosEditables, marca, alQuitar }: {
  ficha: Ficha;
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
          imagen={<FotoDeFicha nombre={ficha.nombre} fotoUrl={producto?.foto_url ?? null} composicion={pieza?.composicion ?? null} recorteUrl={pieza?.recorte_url ?? null} escenaUrl={pieza?.escena_url ?? null} marca={marca} />}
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
                      <button type="button" onClick={() => void confirmar(i)} className="rounded-md bg-white px-2 py-1 text-xs font-semibold ring-1 ring-amber-400">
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
              <button type="button" onClick={() => setEditando(true)} className="rounded-md bg-white px-3 py-1.5 font-semibold ring-1 ring-stone-300">Editar ficha</button>
              <label className="flex items-center gap-2">
                Sección
                <select
                  value={ficha.categoria_id ?? ''}
                  onChange={(e) => void hacer(() => servicio.moverProducto(negocioId, ficha.producto_id, e.target.value))}
                  className="rounded-md border border-stone-300 bg-white px-2 py-1"
                >
                  {!ficha.categoria_id && <option value="">Sin sección</option>}
                  {opciones.map((c) => <option key={c.id} value={c.id}>{nombreCompleto(c, categorias)}</option>)}
                </select>
              </label>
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

/** Las fichas ocupan todo el ancho; en pantallas muy anchas van de a 2 para que no se estiren de más. */
const FICHAS_A_LO_ANCHO = 'grid items-start gap-6 2xl:grid-cols-2';

/**
 * HU06 y N1: el catálogo ordenado en secciones, con la ficha de cada producto.
 * El dueño puede editar una ficha, confirmar lo que el Redactor marcó como no
 * confirmado y mover un producto de sección.
 */
export function Catalogo({ servicio, negocio, situacion, alCambiarEstado }: {
  servicio: Servicio;
  negocio: NegocioGuardado;
  situacion: Situacion;
  /** US-CRE-17: quitar un producto del catálogo o volver a agregarlo. */
  alCambiarEstado?: (productoId: string, estado: 'activo' | 'retirado') => Promise<void>;
}) {
  const { ejecucion } = situacion;
  // Las fichas de los productos que el dueño quitó no se muestran: se guardan para cuando los vuelva a agregar.
  const catalogo = { ...situacion.catalogo, fichas: situacion.catalogo.fichas.filter((f) => negocio.productos.some((p) => p.id === f.producto_id)) };
  const retirados = negocio.retirados ?? [];
  const sePuedeQuitar = Boolean(alCambiarEstado) && puedeExportar(ejecucion) && negocio.productos.length > 1;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    />
  );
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
        <p className="text-stone-600">El Taxónomo está ordenando tus productos en secciones. Las fichas aparecen aquí a medida que se escriben.</p>
      </section>
    );
  }

  return (
    <section aria-label="Catálogo" className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-60">Taxónomo y Redactor</p>
        <h2 className="text-3xl font-bold">Tu catálogo</h2>
        <p className="text-stone-600">
          {secciones.length} {secciones.length === 1 ? 'sección' : 'secciones'} · {catalogo.fichas.length} de {negocio.productos.length} fichas escritas
          {porConfirmar > 0 && ` · ${porConfirmar} ${porConfirmar === 1 ? 'dato' : 'datos'} por confirmar`}
        </p>
        <p className="text-sm text-stone-600">
          <span className="font-semibold text-stone-800">Presentación {ESTILO_DE_PRESENTACION[presentacion.estilo].nombre.toLowerCase()}.</span> {presentacion.motivo}
        </p>
      </header>

      {esperaRevision && (
        <div className="sticky bottom-3 z-10 space-y-3 rounded-2xl bg-stone-900 p-4 text-white shadow-xl sm:p-5">
          <p className="font-semibold">Las fichas están listas para que las revises.</p>
          <p className="text-sm text-stone-200">
            {porConfirmar > 0
              ? `Quedan ${porConfirmar} ${porConfirmar === 1 ? 'dato' : 'datos'} por confirmar, resaltados en amarillo. Puedes seguir y revisarlos después: ninguno se publica sin avisarte.`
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
            {propias.length > 0 && <div className={FICHAS_A_LO_ANCHO}>{propias.map(tarjeta)}</div>}
            {subcategorias.map((sub) => {
              const fichas = enOrden(catalogo.fichas.filter((f) => f.categoria_id === sub.id));
              if (fichas.length === 0) return null;
              return (
                <div key={sub.id} className="space-y-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] opacity-70">{sub.nombre}</p>
                  <div className={FICHAS_A_LO_ANCHO}>{fichas.map(tarjeta)}</div>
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
          <div className={FICHAS_A_LO_ANCHO}>{enOrden(sinSeccion).map(tarjeta)}</div>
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

      {sinFicha.length > 0 && (
        <section aria-label="Fichas en camino" className="rounded-2xl bg-white/80 p-4 text-sm text-stone-600 ring-1 ring-black/10">
          <p className="flex items-center gap-2 font-semibold text-stone-800"><Girando /> Escribiendo la ficha de:</p>
          <ul className="mt-1 list-disc pl-5">{sinFicha.map((p) => <li key={p.id}>{p.nombre}</li>)}</ul>
        </section>
      )}
    </section>
  );
}
