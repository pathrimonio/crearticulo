import { useId, useState } from 'react';
import { IDEA_MAXIMA, montoEnDolares, NIVELES, quedanEscenas, TOPE_DE_ESCENAS, type DisponibilidadDeNiveles, type NivelDeDetalle } from '@crearticulo/agents';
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
export function EscenasDePieza({ productoId, nombre, escenas, nivel, disponibles, enUso, sinFoto, alCrear, alUsar, alAdjuntar }: {
  /** Para recordar la última idea que escribió para este producto. */
  productoId?: string;
  nombre: string;
  escenas: EscenaConUrl[];
  /** El último nivel que usó: viene elegido al abrir el formulario. */
  nivel: NivelDeDetalle;
  disponibles?: DisponibilidadDeNiveles | null;
  /** La escena que el producto usa como imagen, si usa una. */
  enUso: string | null;
  sinFoto: boolean;
  alCrear: (idea: string | undefined, nivel: NivelDeDetalle) => Promise<void>;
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
      await alCrear(idea.trim() || undefined, elegido);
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
          <ElegirNivel valor={elegido} alCambiar={setElegido} disponibles={disponibles} />
          <p className="text-xs text-stone-500">Usa los colores y el estilo de tu marca.</p>
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" tamano="sm">Crear escena por {costo}</Boton>
            <Boton tamano="sm" variante="fantasma" onClick={() => setAbierto(false)}>Cancelar</Boton>
          </div>
        </form>
      ) : (
        <Boton tamano="sm" variante="secundario" onClick={() => { if (!idea && productoId) setIdeaEnPantalla(leerIdea(productoId, escenas)); setElegido(nivel); setAbierto(true); }} icono={<span aria-hidden="true">✦</span>} title={idea ? `Tu última idea: ${idea}` : undefined}>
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
