import { useEffect, useId, useRef, useState } from 'react';
import {
  alternarFotoElegida, CONSULTA_MAXIMA, DESCRIPCION_MAXIMA, etiquetaDeFuente, FOTOS_DE_GALERIA, LICENCIA_DEL_SITIO, NOMBRES_DE_FUENTE, problemaDeFotoSubida,
  type FotoParaNuevo, type ResultadoDeFotosParaNuevo,
} from '@crearticulo/agents';
import { leerPrecio } from '../borrador.ts';
import { Boton } from '../componentes/ui.tsx';
import { LARGO_DE_SECCION, nombreDeSeccion as limpiarNombreDeSeccion, type BusquedaDeFotoNueva, type CategoriaGuardada, type ProductoNuevo } from '../servicio/tipos.ts';

/** En el selector de sección: escribir el nombre de una sección nueva. */
const OTRA_SECCION = '__otra__';

/** De dónde sale la foto del producto nuevo: la que sube, una encontrada o una creada con IA. */
type FotoElegida =
  | { de: 'archivo'; archivo: File }
  /** Una o varias de internet: la primera es la principal y las demás van a la galería de su ficha. */
  | { de: 'internet'; fotos: FotoParaNuevo[] }
  | { de: 'ia' };

/**
 * El formulario para registrar un producto o servicio nuevo desde el catálogo.
 * Pide lo justo (nombre, precio, sección y una foto); el Redactor escribe la
 * ficha y el Diseñador prepara la imagen, como con los demás productos.
 * La foto se pide antes de agregarlo: la sube, o el agente la busca con el
 * nombre y la descripción y el dueño elige una con un toque; si no encuentra
 * ninguna, se puede crear con IA.
 */
export function AgregarProducto({ secciones, nombreDeSeccion, vuelveARevision, alGuardar, alCerrar, buscarFotos, crearSeccion }: {
  /** Crea una sección nueva del catálogo (con "Otra…"); sin ella solo se eligen las que hay. */
  crearSeccion?: (nombre: string) => Promise<CategoriaGuardada>;
  /** Las secciones y subsecciones del catálogo, en orden. */
  secciones: CategoriaGuardada[];
  nombreDeSeccion: (categoria: CategoriaGuardada) => string;
  /** El catálogo ya estaba armado: la imagen nueva se revisa antes de armarlo otra vez. */
  vuelveARevision: boolean;
  alGuardar: (nuevo: ProductoNuevo) => Promise<void>;
  alCerrar: () => void;
  /** Busca fotos en internet con el nombre y la descripción; sin ella solo se puede subir o crear con IA. */
  buscarFotos?: (busqueda: BusquedaDeFotoNueva) => Promise<ResultadoDeFotosParaNuevo>;
}) {
  const id = useId();
  const nombreRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<ProductoNuevo['tipo']>('producto');
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [notas, setNotas] = useState('');
  const [seccion, setSeccion] = useState('');
  const [seccionNueva, setSeccionNueva] = useState('');
  const [elegida, setElegida] = useState<FotoElegida | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const foto = elegida?.de === 'archivo' ? elegida.archivo : null;
  const fotoRef = useRef<HTMLDivElement>(null);
  // La búsqueda de fotos con el nombre y la descripción.
  const [buscando, setBuscando] = useState(false);
  const [encontradas, setEncontradas] = useState<ResultadoDeFotosParaNuevo | null>(null);
  const [rotas, setRotas] = useState<Set<string>>(() => new Set());
  const [otraConsulta, setOtraConsulta] = useState('');
  const [errorDeBusqueda, setErrorDeBusqueda] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => nombreRef.current?.focus(), []);
  useEffect(() => {
    if (!foto || typeof URL.createObjectURL !== 'function') {
      setVista(null);
      return;
    }
    const url = URL.createObjectURL(foto);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  function elegirFoto(archivo: File | undefined) {
    if (!archivo) return;
    const problema = problemaDeFotoSubida(archivo);
    setError(problema);
    if (!problema) setElegida({ de: 'archivo', archivo });
  }

  async function buscar(consulta?: string) {
    if (!buscarFotos) return;
    if (!nombre.trim()) {
      setErrorDeBusqueda(`Escribe primero el nombre del ${tipo} para buscar su foto.`);
      nombreRef.current?.focus();
      return;
    }
    setBuscando(true);
    setErrorDeBusqueda(null);
    try {
      const resultado = await buscarFotos({ nombre: nombre.trim(), notas: notas.trim() || undefined, consulta: consulta?.trim() || undefined });
      setRotas(new Set());
      setEncontradas(resultado);
    } catch (e) {
      setErrorDeBusqueda((e as Error).message);
    } finally {
      setBuscando(false);
    }
  }

  function quitarFoto() {
    setElegida(null);
  }

  async function guardar() {
    const numero = leerPrecio(precio);
    if (numero !== null && Number.isNaN(numero)) {
      setError('Escribe el precio con números, por ejemplo 45.90, o déjalo vacío para "Precio a consultar".');
      return;
    }
    if (!nombre.trim()) {
      setError(`Escribe el nombre del ${tipo}.`);
      nombreRef.current?.focus();
      return;
    }
    let nombreNuevo: string | null = null;
    if (seccion === OTRA_SECCION) {
      try {
        nombreNuevo = limpiarNombreDeSeccion(seccionNueva);
      } catch (e) {
        setError((e as Error).message);
        return;
      }
    }
    if (!elegida) {
      setError(buscarFotos
        ? 'Falta la foto: súbela, o toca "No tengo foto" y elige una de las que encontremos.'
        : 'Falta la foto: súbela o créala con IA.');
      fotoRef.current?.focus();
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      // La sección nueva se crea al guardar, para no dejar secciones vacías si el dueño se arrepiente.
      const categoriaId = nombreNuevo && crearSeccion ? (await crearSeccion(nombreNuevo)).id : seccion === OTRA_SECCION ? null : seccion || null;
      await alGuardar({
        tipo, nombre: nombre.trim(), precio: numero, notas_dueno: notas.trim() || undefined, categoria_id: categoriaId,
        foto,
        foto_encontrada: elegida.de === 'internet' ? elegida.fotos[0] : null,
        fotos_extra: elegida.de === 'internet' ? elegida.fotos.slice(1) : [],
        foto_con_ia: elegida.de === 'ia',
      });
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const campo = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 sm:text-sm';
  return (
    <form aria-labelledby={`${id}-titulo`} className="space-y-4 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-5"
      onSubmit={(e) => { e.preventDefault(); void guardar(); }}
      onKeyDown={(e) => { if (e.key === 'Escape' && !guardando) alCerrar(); }}>
      <div className="space-y-1">
        <h3 id={`${id}-titulo`} className="text-lg font-semibold">Agregar un producto o servicio</h3>
        <p className="text-sm text-stone-600">
          Escribimos su ficha y preparamos su imagen con tu marca, como con los demás.
          {vuelveARevision && ' Tu catálogo vuelve a la revisión de imágenes para que apruebes la nueva, y después se arma otra vez.'}
        </p>
      </div>

      <div role="radiogroup" aria-label="Qué vas a agregar" className="inline-flex rounded-full bg-stone-100 p-1">
        {(['producto', 'servicio'] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
            className={`min-h-11 rounded-full px-4 text-sm font-medium sm:min-h-9 ${tipo === t ? 'bg-white shadow-sm ring-1 ring-black/10' : 'text-stone-600 hover:text-stone-900'}`}>
            {t === 'producto' ? 'Producto' : 'Servicio'}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Nombre</span>
          <input ref={nombreRef} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} required autoComplete="off"
            placeholder="Como lo conocen tus clientes" className={campo} />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Precio</span>
          <input value={precio} onChange={(e) => setPrecio(e.target.value)} inputMode="decimal" placeholder="Vacío: a consultar" className={campo} />
        </label>
      </div>

      {(secciones.length > 0 || crearSeccion) && (
        <div className="space-y-2">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Sección</span>
            <select value={seccion} onChange={(e) => setSeccion(e.target.value)} className={campo}>
              <option value="">Sin sección por ahora</option>
              {secciones.map((c) => <option key={c.id} value={c.id}>{nombreDeSeccion(c)}</option>)}
              {crearSeccion && <option value={OTRA_SECCION}>Otra…</option>}
            </select>
          </label>
          {seccion === OTRA_SECCION && (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Nombre de la sección nueva</span>
              <input value={seccionNueva} onChange={(e) => setSeccionNueva(e.target.value)} maxLength={LARGO_DE_SECCION} autoFocus
                placeholder="Por ejemplo: Accesorios" className={campo} />
            </label>
          )}
        </div>
      )}

      <label className="block space-y-1 text-sm">
        <span className="font-medium">Qué es, cómo es, qué incluye <span className="font-normal text-stone-500">(opcional)</span></span>
        <textarea value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={DESCRIPCION_MAXIMA} rows={2} className={campo}
          placeholder="Lo que escribas aquí lo usamos para su ficha." />
      </label>

      <div ref={fotoRef} tabIndex={-1} role="group" aria-labelledby={`${id}-foto`} className="space-y-2 text-sm outline-none">
        <p id={`${id}-foto`} className="font-medium">Foto</p>
        {elegida && elegida.de !== 'internet' ? (
          <div className="flex flex-wrap items-center gap-3">
            {elegida.de === 'ia' ? (
              <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-lg bg-violet-50 text-2xl text-violet-700 ring-1 ring-violet-200">✦</span>
            ) : (
              vista && <img src={vista} alt={`Foto de ${nombre.trim() || `tu ${tipo}`}`} className="h-16 w-16 rounded-lg object-cover ring-1 ring-black/10" />
            )}
            <p className="min-w-0 flex-1 text-stone-700">
              {elegida.de === 'archivo' && 'Tu foto.'}
              {elegida.de === 'ia' && 'La creamos con IA al agregarlo, con su nombre y su descripción.'}
            </p>
            <Boton tamano="sm" variante="fantasma" onClick={quitarFoto} disabled={guardando}>Cambiar foto</Boton>
          </div>
        ) : (
          <>
            {elegida?.de === 'internet' && (
              <ElegidasDeInternet fotos={elegida.fotos} nombre={nombre.trim() || `tu ${tipo}`} alQuitarTodas={quitarFoto} deshabilitado={guardando} />
            )}
            <div hidden={elegida?.de === 'internet'} className="flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-800 focus-within:ring-2 focus-within:ring-stone-900 focus-within:ring-offset-2 sm:min-h-9">
                Subir foto
                <input type="file" accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif" className="sr-only"
                  onChange={(e) => { elegirFoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {buscarFotos && !encontradas && (
                <Boton tamano="sm" variante="secundario" cargando={buscando} onClick={() => void buscar()}>
                  {buscando ? 'Buscando su foto…' : 'No tengo foto: búscala'}
                </Boton>
              )}
            </div>
            {buscarFotos && !encontradas && !buscando && !elegida && (
              <p className="text-xs text-stone-500">Si no tienes una, la buscamos en internet con el nombre y la descripción.</p>
            )}
            {!buscarFotos && (
              <Boton tamano="sm" variante="fantasma" onClick={() => setElegida({ de: 'ia' })}>Crear la foto con IA</Boton>
            )}
            {encontradas && (
              <FotosEncontradas
                resultado={encontradas}
                rotas={rotas}
                alRomperse={(url) => setRotas((antes) => new Set(antes).add(url))}
                elegidas={elegida?.de === 'internet' ? elegida.fotos : []}
                alElegir={(f) => setElegida((antes) => {
                  const fotos = alternarFotoElegida(antes?.de === 'internet' ? antes.fotos : [], f);
                  return fotos.length > 0 ? { de: 'internet', fotos } : null;
                })}
                alCrearConIa={() => setElegida({ de: 'ia' })}
                buscando={buscando}
                otraConsulta={otraConsulta}
                alCambiarConsulta={setOtraConsulta}
                alBuscarOtra={() => void buscar(otraConsulta)}
              />
            )}
            {errorDeBusqueda && <p role="alert" className="text-sm text-red-700">{errorDeBusqueda}</p>}
          </>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" cargando={guardando}>Agregar al catálogo</Boton>
        <Boton variante="fantasma" onClick={alCerrar} disabled={guardando}>Cancelar</Boton>
      </div>
    </form>
  );
}

/** Las fotos de internet que eligió: la principal y las que irán a la galería de su ficha. */
function ElegidasDeInternet({ fotos, nombre, alQuitarTodas, deshabilitado }: {
  fotos: FotoParaNuevo[];
  nombre: string;
  alQuitarTodas: () => void;
  deshabilitado: boolean;
}) {
  const [principal, ...otras] = fotos;
  if (!principal) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1.5">
        <img src={principal.imagen_url} referrerPolicy="no-referrer" alt={`Foto de ${nombre}`} className="h-16 w-16 rounded-lg object-cover ring-2 ring-stone-900" />
        {otras.map((f, i) => (
          <img key={f.imagen_url} src={f.imagen_url} referrerPolicy="no-referrer" alt={`Foto ${i + 2} de ${nombre}`} className="h-11 w-11 rounded-md object-cover ring-1 ring-black/10" />
        ))}
      </div>
      <p className="min-w-0 flex-1 text-stone-700">
        Foto de internet, de {principal.dominio} ({etiquetaDeFuente(principal)}). La usamos como imagen ilustrativa.
        {otras.length === 1 && ' La otra se ve en su ficha.'}
        {otras.length > 1 && ` Las otras ${otras.length} se ven en su ficha.`}
      </p>
      <Boton tamano="sm" variante="fantasma" onClick={alQuitarTodas} disabled={deshabilitado}>Cambiar foto</Boton>
    </div>
  );
}

/** Las fotos que encontró la búsqueda, para elegir una o varias con un toque; si no hay, ofrece crearla con IA. */
function FotosEncontradas({ resultado, rotas, alRomperse, elegidas, alElegir, alCrearConIa, buscando, otraConsulta, alCambiarConsulta, alBuscarOtra }: {
  resultado: ResultadoDeFotosParaNuevo;
  /** Las que ya eligió, en orden: la primera es la principal. */
  elegidas: FotoParaNuevo[];
  rotas: Set<string>;
  alRomperse: (url: string) => void;
  alElegir: (foto: FotoParaNuevo) => void;
  alCrearConIa: () => void;
  buscando: boolean;
  otraConsulta: string;
  alCambiarConsulta: (texto: string) => void;
  alBuscarOtra: () => void;
}) {
  const fotos = resultado.fotos.filter((f) => !rotas.has(f.imagen_url));
  const sinFotos = fotos.length === 0;
  return (
    <div className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-black/5">
      {sinFotos ? (
        <div className="space-y-2">
          <p className="text-stone-700">No encontramos fotos de “{resultado.consulta}”. Puedes crearla con IA con su nombre y su descripción.</p>
          <Boton tamano="sm" onClick={alCrearConIa}>Crear la foto con IA</Boton>
        </div>
      ) : (
        <>
          <p className="text-stone-700">Toca las que se parecen a tu producto, hasta {FOTOS_DE_GALERIA}. La primera que elijas es la principal.</p>
          <ul aria-label="Fotos encontradas" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {fotos.map((f, i) => {
              const puesto = elegidas.findIndex((e) => e.imagen_url === f.imagen_url);
              const elegida = puesto >= 0;
              const lleno = !elegida && elegidas.length >= FOTOS_DE_GALERIA;
              return (
              <li key={f.imagen_url} className="min-w-0">
                <button type="button" onClick={() => alElegir(f)} aria-pressed={elegida} disabled={lleno}
                  aria-label={`Usar la foto ${i + 1}, de ${f.dominio} (${etiquetaDeFuente(f)})`}
                  className={`relative block aspect-square w-full overflow-hidden rounded-lg bg-white ring-1 hover:ring-2 hover:ring-stone-900 focus-visible:ring-2 focus-visible:ring-stone-900 disabled:cursor-not-allowed disabled:opacity-40 ${elegida ? 'ring-[3px] ring-stone-900' : 'ring-black/10'}`}>
                  <img src={f.imagen_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => alRomperse(f.imagen_url)}
                    className="h-full w-full object-cover" />
                  {elegida && (
                    <span aria-hidden="true" className="absolute left-1 top-1 rounded-full bg-stone-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {puesto === 0 ? 'Principal' : puesto + 1}
                    </span>
                  )}
                </button>
                <p className="mt-1 truncate text-[11px] leading-tight text-stone-500" title={etiquetaDeFuente(f)}>
                  <span className="font-medium text-stone-700">{NOMBRES_DE_FUENTE[f.fuente]}</span> · {f.licencia || LICENCIA_DEL_SITIO}
                </p>
              </li>
              );
            })}
          </ul>
          <p className="text-xs text-stone-500">
            Primero van las que se parecen a tu producto. Las de Google y la web son de otros sitios y las de Pixabay y Openverse son libres; en tu catálogo todas dirán que la imagen es ilustrativa.{' '}
            <button type="button" onClick={alCrearConIa} className="font-medium text-stone-800 underline underline-offset-2">Ninguna se parece: créala con IA</button>
          </p>
        </>
      )}
      {resultado.restantes > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-0 flex-1 space-y-1 text-xs">
            <span className="font-medium text-stone-700">Buscar con otras palabras</span>
            <input value={otraConsulta} onChange={(e) => alCambiarConsulta(e.target.value)} maxLength={CONSULTA_MAXIMA}
              onKeyDown={(e) => {
                // Enter busca otra vez, sin enviar el formulario del producto.
                if (e.key === 'Enter') { e.preventDefault(); if (otraConsulta.trim()) alBuscarOtra(); }
              }}
              placeholder="Por ejemplo la marca y el modelo"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 sm:text-sm" />
          </label>
          <Boton tamano="sm" variante="secundario" cargando={buscando} disabled={!otraConsulta.trim()} onClick={alBuscarOtra}>Buscar</Boton>
        </div>
      )}
    </div>
  );
}
