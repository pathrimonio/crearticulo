import { useId, useRef, useState } from 'react';
import {
  CONSULTA_MAXIMA,
  costoDeTavily,
  CREDITOS_POR_BUSQUEDA,
  IDEA_MAXIMA,
  MENSAJE_DE_FOTO,
  mensajeSinFotos,
  montoEnDolares,
  NIVELES,
  problemaDeFotoSubida,
  quedanBusquedas,
  quedanEscenas,
  TOPE_DE_BUSQUEDAS_DE_FOTOS,
  TOPE_DE_ESCENAS,
  type DisponibilidadDeNiveles,
  type ImagenEncontrada,
  type NivelDeDetalle,
  type ResultadoDeBusquedaDeFotos,
  type ResultadoDeFoto,
} from '@crearticulo/agents';
import type { EscenaConUrl } from '../servicio/tipos.ts';
import { guardarIdea, leerIdea } from './ideaGuardada.ts';
import { Aviso, Boton } from './ui.tsx';
import { ElegirNivel } from './NivelDeDetalle.tsx';

type Modo = 'buscar' | 'ia';

/** Lo que se le dice al dueño después de buscar fotos en internet. */
type AvisoDeBusqueda =
  | { tipo: 'encontradas' }
  | { tipo: 'sin_fotos'; texto: string }
  | { tipo: 'error'; texto: string };

/**
 * Un producto guardado sin imagen: el botón "Adjuntar imagen" ofrece subir la
 * foto del dueño, buscar una en internet o crearla con IA. Con la elegida se
 * arma la imagen de catálogo con los colores y el diseño de su marca. Buscar
 * (Tavily) y crear con IA (Gemini) se cobran: cada botón dice cuánto cuesta.
 */
export function AdjuntarImagen({
  productoId, nombre, consultaInicial, encontradas, busquedasHechas, escenas, nivel, disponibles, abierto, alCambiarAbierto,
  alBuscar, alUsar, alSubir, alCrearConIa, alUsarConIa,
}: {
  productoId: string;
  nombre: string;
  consultaInicial: string;
  /** Las fotos encontradas para este producto que todavía puede elegir. */
  encontradas: ImagenEncontrada[];
  busquedasHechas: number;
  /** Las imágenes con IA del producto (comparten el tope de las escenas). */
  escenas: EscenaConUrl[];
  /** El último nivel que usó: viene elegido en el formulario. */
  nivel: NivelDeDetalle;
  disponibles?: DisponibilidadDeNiveles | null;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
  alBuscar: (consulta: string) => Promise<ResultadoDeBusquedaDeFotos>;
  alUsar: (imagenId: string) => Promise<ResultadoDeFoto>;
  alSubir: (archivo: File) => Promise<ResultadoDeFoto>;
  alCrearConIa: (idea: string | undefined, nivel: NivelDeDetalle) => Promise<void>;
  alUsarConIa: (escenaId: string) => Promise<ResultadoDeFoto>;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [consulta, setConsulta] = useState(consultaInicial);
  const [idea, setIdeaEnPantalla] = useState(() => leerIdea(productoId, escenas));
  const [elegido, setElegido] = useState<NivelDeDetalle>(nivel);
  const [ocupado, setOcupado] = useState<'buscar' | 'usar' | 'subir' | 'crear' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [avisoDeBusqueda, setAvisoDeBusqueda] = useState<AvisoDeBusqueda | null>(null);
  /** Fotos encontradas que el navegador no pudo mostrar: se esconden. */
  const [rotas, setRotas] = useState<ReadonlySet<string>>(() => new Set());
  const visibles = encontradas.filter((imagen) => !rotas.has(imagen.id));
  const quedan = quedanBusquedas(busquedasHechas);
  const costoDeBusqueda = montoEnDolares(costoDeTavily(CREDITOS_POR_BUSQUEDA));
  const quedanConIa = quedanEscenas(escenas);
  const costoConIa = montoEnDolares(NIVELES[elegido].escenas.usdPorImagen);
  const creadas = escenas.filter((e) => e.estado === 'lista' && e.url);
  const fallida = [...escenas].reverse().find((e) => e.estado === 'fallida');

  function setIdea(nueva: string) {
    setIdeaEnPantalla(nueva);
    guardarIdea(productoId, nueva);
  }

  async function hacer(tipo: 'buscar' | 'usar' | 'subir' | 'crear', accion: () => Promise<ResultadoDeFoto | void>) {
    setOcupado(tipo);
    setError(null);
    setListo(null);
    setAvisoDeBusqueda(null);
    try {
      const resultado = await accion();
      if (resultado) setListo(MENSAJE_DE_FOTO[resultado]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function buscar() {
    if (ocupado !== null || !consulta.trim()) return;
    setOcupado('buscar');
    setError(null);
    setListo(null);
    setAvisoDeBusqueda(null);
    try {
      const respuesta = await alBuscar(consulta);
      setRotas(new Set());
      setAvisoDeBusqueda(respuesta.encontradas > 0
        ? { tipo: 'encontradas' }
        : { tipo: 'sin_fotos', texto: mensajeSinFotos(respuesta.consulta ?? consulta.trim(), respuesta.restantes) });
    } catch (e) {
      setAvisoDeBusqueda({ tipo: 'error', texto: (e as Error).message || 'No pudimos buscar fotos. Intenta de nuevo.' });
    } finally {
      setOcupado(null);
    }
  }

  function elegirArchivo(archivo: File | undefined) {
    if (entrada.current) entrada.current.value = '';
    if (!archivo) return;
    const problema = problemaDeFotoSubida(archivo);
    if (problema) {
      setListo(null);
      setError(problema);
      return;
    }
    void hacer('subir', () => alSubir(archivo));
  }

  const opcion = (activo: boolean) =>
    `flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-2 text-xs font-semibold ring-1 transition ${
      activo ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-800 ring-stone-300 hover:bg-stone-100'}`;

  return (
    <section aria-label={`Adjuntar imagen de ${nombre}`} className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-stone-600">Adjunta una imagen y armamos su imagen de catálogo con los colores de tu marca.</p>
        <Boton tamano="sm" aria-expanded={abierto} onClick={() => alCambiarAbierto(!abierto)} icono={<span aria-hidden="true">＋</span>}>
          Adjuntar imagen
        </Boton>
      </div>

      {/* Siempre en la página para poder elegir la foto directo desde "Subir mi foto". */}
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label={`Subir una foto de ${nombre}`}
        onChange={(e) => elegirArchivo(e.target.files?.[0])}
      />

      {abierto && (
        <>
          <div role="group" aria-label={`Cómo adjuntar la imagen de ${nombre}`} className="flex gap-2">
            <button type="button" className={opcion(false)} disabled={ocupado !== null} onClick={() => entrada.current?.click()}>
              <span aria-hidden="true">⬆</span>Subir mi foto
            </button>
            <button type="button" className={opcion(modo === 'buscar')} aria-pressed={modo === 'buscar'} onClick={() => setModo(modo === 'buscar' ? null : 'buscar')}>
              <span aria-hidden="true">⌕</span>Buscar en la web
            </button>
            <button type="button" className={opcion(modo === 'ia')} aria-pressed={modo === 'ia'} onClick={() => setModo(modo === 'ia' ? null : 'ia')}>
              <span aria-hidden="true">✦</span>Crear con IA
            </button>
          </div>
          {ocupado === 'subir' && <p aria-live="polite" className="text-sm text-stone-600">Subiendo tu foto…</p>}
          {modo === null && ocupado !== 'subir' && <p className="text-xs text-stone-500">Tu foto: JPG, PNG o WEBP, hasta 10 MB.</p>}

          {modo === 'buscar' && (
            <form
              className="space-y-2"
              aria-label={`Buscar fotos de ${nombre} en internet`}
              onSubmit={(e) => { e.preventDefault(); void buscar(); }}
            >
              <label className="etiqueta" htmlFor={`${id}-consulta`}>Qué buscar</label>
              <input
                id={`${id}-consulta`}
                value={consulta}
                maxLength={CONSULTA_MAXIMA}
                onChange={(e) => setConsulta(e.target.value)}
                placeholder="Por ejemplo: la marca y el modelo"
                className="campo"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Boton type="submit" tamano="sm" cargando={ocupado === 'buscar'} disabled={ocupado !== null || quedan === 0 || !consulta.trim()}>
                  Buscar fotos en internet
                </Boton>
                <span className="text-xs text-stone-500">
                  {quedan === 0 ? `Ya hiciste las ${TOPE_DE_BUSQUEDAS_DE_FOTOS} búsquedas.` : `Cuesta ${costoDeBusqueda}. Quedan ${quedan} de ${TOPE_DE_BUSQUEDAS_DE_FOTOS}; si no trae fotos, no se descuenta.`}
                </span>
              </div>
              <div aria-live="polite" className="space-y-2">
                {ocupado === 'buscar' && <p className="text-sm text-stone-600">Buscando fotos en internet…</p>}
                {ocupado !== 'buscar' && avisoDeBusqueda?.tipo === 'encontradas' && (
                  visibles.length > 0 ? (
                    <Aviso tono="exito" role="status">
                      {visibles.length === 1 ? 'Encontramos 1 foto.' : `Encontramos ${visibles.length} fotos.`} Toca “Usar” en la que te guste.
                    </Aviso>
                  ) : encontradas.length > 0 ? (
                    <Aviso tono="atencion" role="status">
                      No pudimos mostrar las fotos que encontramos. Prueba con otras palabras o sube tu foto.
                    </Aviso>
                  ) : (
                    <p className="text-sm text-stone-600">Cargando las fotos encontradas…</p>
                  )
                )}
                {ocupado !== 'buscar' && avisoDeBusqueda?.tipo === 'sin_fotos' && (
                  <Aviso tono="atencion" role="status">{avisoDeBusqueda.texto}</Aviso>
                )}
                {ocupado !== 'buscar' && avisoDeBusqueda?.tipo === 'error' && (
                  <Aviso tono="error" role="alert">
                    <p>{avisoDeBusqueda.texto}</p>
                    <Boton type="submit" tamano="sm" variante="secundario" className="mt-2" disabled={quedan === 0 || !consulta.trim()}>
                      Intentar de nuevo
                    </Boton>
                  </Aviso>
                )}
              </div>
              {visibles.length > 0 && (
                <ul aria-label={`Fotos encontradas de ${nombre}`} className="grid grid-cols-3 gap-2">
                  {visibles.map((imagen, i) => (
                    <li key={imagen.id} className="space-y-1">
                      <img
                        src={imagen.imagen_url}
                        alt={`Foto ${i + 1} encontrada de ${nombre}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setRotas((antes) => new Set(antes).add(imagen.id))}
                        className="aspect-square w-full rounded-lg bg-white object-contain ring-1 ring-black/10"
                      />
                      <p className="truncate text-[11px] text-stone-500" title={imagen.dominio}>{imagen.dominio}</p>
                      <Boton
                        tamano="sm"
                        variante="secundario"
                        className="w-full"
                        disabled={ocupado !== null}
                        onClick={() => void hacer('usar', () => alUsar(imagen.id))}
                        aria-label={`Usar la foto ${i + 1} para ${nombre}`}
                      >
                        Usar
                      </Boton>
                    </li>
                  ))}
                </ul>
              )}
            </form>
          )}

          {modo === 'ia' && (
            <div className="space-y-2">
              {creadas.length > 0 && (
                <ul aria-label={`Imágenes creadas con IA de ${nombre}`} className="grid grid-cols-3 gap-2">
                  {creadas.map((escena, i) => (
                    <li key={escena.id} className="space-y-1">
                      <img src={escena.url!} alt={`Imagen ${i + 1} creada con IA de ${nombre}`} className="aspect-square w-full rounded-lg object-cover ring-1 ring-black/10" />
                      <Boton
                        tamano="sm"
                        variante="secundario"
                        className="w-full"
                        disabled={ocupado !== null}
                        onClick={() => void hacer('usar', () => alUsarConIa(escena.id))}
                        aria-label={`Usar la imagen ${i + 1} creada con IA para ${nombre}`}
                      >
                        Usar
                      </Boton>
                    </li>
                  ))}
                </ul>
              )}
              {fallida?.error && <p className="text-xs text-amber-800">La última imagen no se pudo crear: {fallida.error}</p>}
              {quedanConIa === 0 ? (
                <p className="text-xs text-stone-500">Ya creaste las {TOPE_DE_ESCENAS} imágenes con IA de este producto.</p>
              ) : ocupado === 'crear' ? (
                <p aria-live="polite" className="text-sm text-stone-600">Creando la imagen. Puede tardar hasta un minuto.</p>
              ) : (
                <form
                  className="space-y-2"
                  aria-label={`Crear una imagen de ${nombre} con IA`}
                  onSubmit={(e) => { e.preventDefault(); void hacer('crear', () => alCrearConIa(idea.trim() || undefined, elegido)); }}
                >
                  <label className="etiqueta" htmlFor={`${id}-idea`}>
                    ¿Cómo la imaginas? <span className="font-normal text-stone-500">(opcional)</span>
                  </label>
                  <div className="relative">
                    <textarea
                      id={`${id}-idea`}
                      className="campo pr-10"
                      rows={2}
                      maxLength={IDEA_MAXIMA}
                      value={idea}
                      onChange={(e) => setIdea(e.target.value)}
                      placeholder="Por ejemplo: el casco negro de frente, sobre una moto en la pista"
                    />
                    {idea && (
                      <button
                        type="button"
                        onClick={() => setIdea('')}
                        aria-label="Borrar la idea"
                        title="Borrar la idea"
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                      >
                        <span aria-hidden="true">✕</span>
                      </button>
                    )}
                  </div>
                  <ElegirNivel valor={elegido} alCambiar={setElegido} disponibles={disponibles} deshabilitado={ocupado !== null} />
                  <p className="text-xs text-stone-500">
                    Se crea con el nombre del producto y el estilo de tu marca, y se marca como imagen ilustrativa. Quedan {quedanConIa} de {TOPE_DE_ESCENAS}.
                  </p>
                  <Boton type="submit" tamano="sm" disabled={ocupado !== null}>Crear imagen por {costoConIa}</Boton>
                </form>
              )}
            </div>
          )}
        </>
      )}

      {listo && <Aviso tono="exito" role="status">{listo}</Aviso>}
      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
    </section>
  );
}
