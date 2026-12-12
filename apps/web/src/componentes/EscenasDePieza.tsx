import { useId, useState } from 'react';
import { ejemploDelEstilo, estilosParaElegir, guiaDelRubro, IDEA_MAXIMA, montoEnDolares, NIVELES, quedanEscenas, TOPE_DE_ESCENAS, type DefinicionDeEstilo, type DisponibilidadDeNiveles, type EstiloCreativo, type NivelDeDetalle } from '@crearticulo/agents';
import type { EscenaConUrl } from '../servicio/tipos.ts';
import { Aviso, Boton } from './ui.tsx';
import { VisorDeImagen } from './VisorDeImagen.tsx';
import { ElegirNivel } from './NivelDeDetalle.tsx';
import { guardarIdea, leerIdea } from './ideaGuardada.ts';

/**
 * Escenas con IA de un producto: Gemini lo pone en un ambiente de la marca y
 * el rubro, con su foto como referencia. Cada escena se cobra a la cuenta de
 * Google del dueño, por eso el botón dice cuánto cuesta y hay un tope de 3.
 */
export function EscenasDePieza({ productoId, nombre, tipo = 'producto', rubro, fotoUrl, escenas, nivel, disponibles, enUso, sinFoto, alCrear, alUsar, alAdjuntar }: {
  /** Para recordar la última idea que escribió para este producto. */
  productoId?: string;
  nombre: string;
  tipo?: 'producto' | 'servicio';
  /** El rubro del negocio: los estilos que mejor le van salen primero, con un ejemplo de su rubro. */
  rubro?: string;
  /** La foto del producto: se muestra en cada estilo para que vea cómo quedaría. */
  fotoUrl?: string | null;
  escenas: EscenaConUrl[];
  /** El último nivel que usó: viene elegido al abrir el formulario. */
  nivel: NivelDeDetalle;
  disponibles?: DisponibilidadDeNiveles | null;
  /** La escena que el producto usa como imagen, si usa una. */
  enUso: string | null;
  sinFoto: boolean;
  alCrear: (idea: string | undefined, nivel: NivelDeDetalle, estilo?: EstiloCreativo) => Promise<void>;
  alUsar: (escenaId: string | null) => Promise<void>;
  /** Producto sin foto: abre "Adjuntar imagen" en la misma tarjeta. */
  alAdjuntar?: () => void;
}) {
  const campoDeIdea = useId();
  const [abierto, setAbierto] = useState(false);
  // La última idea que escribió (o la de su escena más reciente) queda en el campo.
  const [idea, setIdeaEnPantalla] = useState(() => (productoId ? leerIdea(productoId, escenas) : ''));
  const setIdea = (nueva: string) => {
    setIdeaEnPantalla(nueva);
    if (productoId) guardarIdea(productoId, nueva);
  };
  const [elegido, setElegido] = useState<NivelDeDetalle>(nivel);
  // El estilo de la foto se elige con un toque; sin elegir, lo decide el equipo según dónde se usa.
  const [estilo, setEstilo] = useState<EstiloCreativo | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  // "Prefiero escribir mi idea" viene abierto si ya escribió una.
  const [escribiendo, setEscribiendo] = useState(false);
  const idDelRubro = rubro ? guiaDelRubro(rubro)?.id ?? null : null;
  const estilos = estilosParaElegir(idDelRubro, tipo);
  const [creando, setCreando] = useState(false);
  const [usando, setUsando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viendo, setViendo] = useState<number | null>(null);
  const quedan = quedanEscenas(escenas);
  const listas = escenas.filter((e) => e.estado === 'lista' && e.url);
  const fallida = [...escenas].reverse().find((e) => e.estado === 'fallida');
  // Las que la revisión encontró distintas a la foto: se avisa antes de usarlas.
  const aRevisar = listas.map((e, i) => ({ escena: e, numero: i + 1 })).filter(({ escena }) => escena.fiel === false);
  const costo = montoEnDolares(NIVELES[elegido].escenas.usdPorImagen);

  async function crear() {
    setCreando(true);
    setError(null);
    try {
      await alCrear(idea.trim() || undefined, elegido, estilo ?? undefined);
      // La idea se queda en el campo para la próxima escena: puede editarla o borrarla.
      setAbierto(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreando(false);
    }
  }

  async function usar(id: string | null) {
    setUsando(true);
    setError(null);
    try {
      await alUsar(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUsando(false);
    }
  }

  if (sinFoto && alAdjuntar) {
    return (
      <section aria-label={`Escenas con IA de ${nombre}`} className="space-y-2 border-t border-stone-100 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-sm font-semibold">Escenas con IA</h4>
          <span className="text-xs text-stone-500">Quedan {quedan} de {TOPE_DE_ESCENAS}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-stone-500">Adjunta una imagen del producto para crear escenas.</p>
          <Boton tamano="sm" variante="secundario" onClick={alAdjuntar}>Adjuntar imagen</Boton>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={`Escenas con IA de ${nombre}`} className="space-y-2 border-t border-stone-100 pt-3">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold">Escenas con IA</h4>
        <span className="text-xs text-stone-500">Quedan {quedan} de {TOPE_DE_ESCENAS}</span>
      </div>
      {listas.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {listas.map((escena, i) => (
            <li key={escena.id} className="space-y-1">
              <button
                type="button"
                onClick={() => setViendo(i)}
                aria-label={`Ver la escena ${i + 1} en pantalla completa`}
                className="block w-full overflow-hidden rounded-lg ring-1 ring-black/10 transition hover:ring-2 hover:ring-stone-400"
              >
                <img src={escena.url!} alt={`Escena ${i + 1} de ${nombre}`} className="aspect-square w-full object-cover" />
              </button>
              {escena.fiel === false && <p className="text-center text-xs font-medium text-amber-800">Revísala</p>}
              {enUso === escena.id ? (
                <Boton tamano="sm" variante="secundario" className="w-full" disabled={usando} onClick={() => void usar(null)} aria-label={`Dejar de usar la escena ${i + 1}`}>
                  En uso
                </Boton>
              ) : (
                <Boton tamano="sm" variante="secundario" className="w-full" disabled={usando} onClick={() => void usar(escena.id)} aria-label={`Usar la escena ${i + 1} en el catálogo`}>
                  Usar
                </Boton>
              )}
            </li>
          ))}
        </ul>
      )}
      {aRevisar.map(({ escena, numero }) => (
        <p key={escena.id} className="text-xs text-amber-800">
          Escena {numero}: {escena.aviso ?? 'el producto puede verse distinto al de tu foto. Revísala antes de usarla.'}
        </p>
      ))}
      {fallida?.error && <p className="text-xs text-amber-800">La última escena no se pudo crear: {fallida.error}</p>}
      {sinFoto ? (
        <p className="text-xs text-stone-500">Sube una foto de este producto para crear escenas.</p>
      ) : quedan === 0 ? (
        <p className="text-xs text-stone-500">Ya creaste las {TOPE_DE_ESCENAS} escenas de este producto.</p>
      ) : creando ? (
        <p aria-live="polite" className="flex items-center gap-2 text-sm text-stone-600">Creando la escena. Puede tardar hasta un minuto.</p>
      ) : abierto ? (
        <form
          className="space-y-2"
          aria-label={`Crear una escena de ${nombre}`}
          onSubmit={(e) => { e.preventDefault(); void crear(); }}
        >
          <EleccionDeEstilo
            nombre={nombre}
            rubro={idDelRubro}
            fotoUrl={fotoUrl ?? null}
            recomendados={estilos.recomendados}
            otros={estilos.otros}
            verTodos={verTodos}
            alVerTodos={() => setVerTodos(true)}
            valor={estilo}
            alCambiar={setEstilo}
          />
          <details className="group rounded-lg ring-1 ring-stone-200" open={escribiendo} onToggle={(e) => { if (e.target === e.currentTarget) setEscribiendo(e.currentTarget.open); }}>
            <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium text-stone-700">
              Prefiero escribir mi idea <span className="font-normal text-stone-500">(opcional)</span>
            </summary>
            <div className="space-y-2 px-3 pb-3">
            <label className="etiqueta" htmlFor={campoDeIdea}>
              ¿Qué ambiente imaginas? <span className="font-normal text-stone-500">(opcional)</span>
            </label>
            <div className="relative">
              <textarea
                className="campo pr-10"
                rows={2}
                maxLength={IDEA_MAXIMA}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                id={campoDeIdea}
                placeholder="Por ejemplo: sobre una mesa de madera con café, luz de mañana"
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
            {idea && <p className="text-xs text-stone-500">Es tu última idea: edítala o escribe otra encima.</p>}
            </div>
          </details>
          <ElegirNivel valor={elegido} alCambiar={setElegido} disponibles={disponibles} />
          <p className="text-xs text-stone-500">Usa los colores de tu marca y tu producto tal como sale en tu foto.</p>
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" tamano="sm">Crear escena por {costo}</Boton>
            <Boton tamano="sm" variante="fantasma" onClick={() => setAbierto(false)}>Cancelar</Boton>
          </div>
        </form>
      ) : (
        <Boton tamano="sm" variante="secundario" onClick={() => { const ultima = idea || (productoId ? leerIdea(productoId, escenas) : ''); if (!idea) setIdeaEnPantalla(ultima); setEscribiendo(Boolean(ultima)); setElegido(nivel); setEstilo(null); setAbierto(true); }} icono={<span aria-hidden="true">✦</span>} title={idea ? `Tu última idea: ${idea}` : undefined}>
          Crear escena
        </Boton>
      )}
      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
      {viendo !== null && listas.length > 0 && (
        <VisorDeImagen
          titulo={`Escenas de ${nombre}`}
          inicial={viendo}
          alCerrar={() => setViendo(null)}
          imagenes={listas.map((escena, i) => ({
            id: escena.id,
            url: escena.url!,
            alt: `Escena ${i + 1} de ${nombre} en pantalla completa`,
            nombre: `${nombre} escena ${i + 1}`,
          }))}
          acciones={(imagen, i) => enUso === imagen.id ? (
            <Boton variante="claro" disabled={usando} onClick={() => void usar(null)} aria-label={`Dejar de usar la escena ${i + 1}`}>
              En uso
            </Boton>
          ) : (
            <Boton variante="claro" disabled={usando} onClick={() => void usar(imagen.id)} aria-label={`Usar la escena ${i + 1} en el catálogo`}>
              Usar en el catálogo
            </Boton>
          )}
        />
      )}
    </section>
  );
}

/** Cómo se insinúa cada estilo sobre la foto del producto, solo para mostrarlo. */
const VISTA_DEL_ESTILO: Record<EstiloCreativo, { fondo: string; filtro?: string; ajuste?: 'contain' | 'cover' }> = {
  estudio: { fondo: 'linear-gradient(180deg,#f5f5f4,#e7e5e4)', ajuste: 'contain' },
  en_uso: { fondo: '#d6c4a8', filtro: 'sepia(0.25) saturate(1.1) brightness(1.05)', ajuste: 'cover' },
  desde_arriba: { fondo: 'radial-gradient(circle,#fef3c7 40%,#fde68a)', ajuste: 'contain' },
  ingredientes: { fondo: 'radial-gradient(circle at 30% 30%,#bbf7d0,#fde68a 60%,#fecaca)', ajuste: 'contain' },
  lujo: { fondo: 'linear-gradient(135deg,#1c1917,#44403c)', filtro: 'contrast(1.15) brightness(0.95)', ajuste: 'contain' },
  cine: { fondo: '#0c0a09', filtro: 'contrast(1.3) saturate(0.85) brightness(0.9)', ajuste: 'cover' },
  frescura: { fondo: 'radial-gradient(circle,#e0f2fe,#7dd3fc)', filtro: 'saturate(1.2) brightness(1.08)', ajuste: 'contain' },
  flotante: { fondo: 'linear-gradient(180deg,#ede9fe,#f5f5f4)', ajuste: 'contain' },
  detalle: { fondo: '#e7e5e4', filtro: 'contrast(1.1)', ajuste: 'cover' },
  neon: { fondo: 'linear-gradient(135deg,#312e81,#be185d)', filtro: 'saturate(1.4) hue-rotate(-10deg)', ajuste: 'contain' },
  retro: { fondo: '#f4d6a0', filtro: 'sepia(0.55) saturate(1.3) contrast(0.95)', ajuste: 'cover' },
  cliente: { fondo: '#fde4cf', filtro: 'brightness(1.08) saturate(1.05)', ajuste: 'cover' },
};

/**
 * Los estilos de foto para elegir con un toque: primero los de su rubro, con
 * un ejemplo con su producto, y "Lo elige tu equipo" si no quiere decidir.
 */
function EleccionDeEstilo({ nombre, rubro, fotoUrl, recomendados, otros, verTodos, alVerTodos, valor, alCambiar }: {
  nombre: string;
  rubro: string | null;
  fotoUrl: string | null;
  recomendados: DefinicionDeEstilo[];
  otros: DefinicionDeEstilo[];
  verTodos: boolean;
  alVerTodos: () => void;
  valor: EstiloCreativo | null;
  alCambiar: (estilo: EstiloCreativo | null) => void;
}) {
  const grupo = useId();
  const elegidoEsOtro = valor !== null && otros.some((e) => e.id === valor);
  const visibles = verTodos || elegidoEsOtro ? [...recomendados, ...otros] : recomendados;
  const opcion = (estilo: DefinicionDeEstilo | null) => {
    const id = estilo?.id ?? null;
    const marcado = valor === id;
    const vista = estilo ? VISTA_DEL_ESTILO[estilo.id] : null;
    return (
      <li key={id ?? 'equipo'}>
        <label
          className={`relative flex h-full cursor-pointer flex-col gap-1.5 rounded-xl p-2 text-left ring-1 transition focus-within:ring-2 focus-within:ring-orange-400 ${marcado ? 'bg-orange-50 ring-2 ring-stone-900' : 'bg-white ring-stone-200 hover:ring-stone-400'}`}
        >
          <input type="radio" name={grupo} className="sr-only" checked={marcado} onChange={() => alCambiar(id)} />
          <span aria-hidden="true" className="block aspect-[4/3] w-full overflow-hidden rounded-lg" style={{ background: vista?.fondo ?? 'linear-gradient(135deg,#fff7ed,#fed7aa)' }}>
            {fotoUrl ? (
              <img
                src={fotoUrl}
                alt=""
                className={`h-full w-full ${vista?.ajuste === 'cover' ? 'object-cover' : 'object-contain p-2'} ${estilo?.id === 'flotante' ? '-translate-y-1 drop-shadow-xl' : ''} ${estilo?.id === 'detalle' ? 'scale-150' : ''}`}
                style={vista?.filtro ? { filter: vista.filtro } : undefined}
              />
            ) : (
              <span className="flex h-full items-center justify-center text-2xl text-stone-500">✦</span>
            )}
          </span>
          <span className="text-sm font-semibold leading-tight">{estilo?.nombre ?? 'Lo elige tu equipo'}</span>
          <span className="text-xs leading-snug text-stone-600">
            {estilo ? ejemploDelEstilo(estilo.id, rubro, nombre) : 'Según dónde la vas a usar, con el estilo de tu catálogo.'}
          </span>
        </label>
      </li>
    );
  };
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="etiqueta">Elige el estilo de la foto</legend>
      <p className="text-xs text-stone-500">Toca uno y tu equipo arma la escena. Tu producto sale igual que en tu foto.</p>
      <ul role="list" aria-label="Estilos de foto" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {opcion(null)}
        {visibles.map((estilo) => opcion(estilo))}
      </ul>
      {!verTodos && !elegidoEsOtro && otros.length > 0 && (
        <Boton tamano="sm" variante="fantasma" onClick={alVerTodos}>Ver más estilos ({otros.length})</Boton>
      )}
    </fieldset>
  );
}
