import { useState } from 'react';
import { IDEA_MAXIMA, montoEnDolares, NIVELES, quedanEscenas, TOPE_DE_ESCENAS, type NivelDeDetalle } from '@crearticulo/agents';
import type { EscenaConUrl } from '../servicio/tipos.ts';
import { Aviso, Boton } from './ui.tsx';
import { VisorDeImagen } from './VisorDeImagen.tsx';

/**
 * Escenas con IA de un producto: Gemini lo pone en un ambiente de la marca y
 * el rubro, con su foto como referencia. Cada escena se cobra a la cuenta de
 * Google del dueño, por eso el botón dice cuánto cuesta y hay un tope de 3.
 */
export function EscenasDePieza({ nombre, escenas, nivel, enUso, sinFoto, alCrear, alUsar }: {
  nombre: string;
  escenas: EscenaConUrl[];
  nivel: NivelDeDetalle;
  /** La escena que el producto usa como imagen, si usa una. */
  enUso: string | null;
  sinFoto: boolean;
  alCrear: (idea?: string) => Promise<void>;
  alUsar: (escenaId: string | null) => Promise<void>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [idea, setIdea] = useState('');
  const [creando, setCreando] = useState(false);
  const [usando, setUsando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viendo, setViendo] = useState<number | null>(null);
  const quedan = quedanEscenas(escenas);
  const listas = escenas.filter((e) => e.estado === 'lista' && e.url);
  const fallida = [...escenas].reverse().find((e) => e.estado === 'fallida');
  const costo = montoEnDolares(NIVELES[nivel].escenas.usdPorImagen);

  async function crear() {
    setCreando(true);
    setError(null);
    try {
      await alCrear(idea.trim() || undefined);
      setAbierto(false);
      setIdea('');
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
          <label className="etiqueta">
            ¿Qué ambiente imaginas? <span className="font-normal text-stone-500">(opcional)</span>
            <textarea
              className="campo"
              rows={2}
              maxLength={IDEA_MAXIMA}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="Por ejemplo: sobre una mesa de madera con café, luz de mañana"
            />
          </label>
          <p className="text-xs text-stone-500">Usa los colores y el estilo de tu marca. Cuesta {costo}, que Google cobra a tu cuenta de facturación.</p>
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" tamano="sm">Crear escena por {costo}</Boton>
            <Boton tamano="sm" variante="fantasma" onClick={() => setAbierto(false)}>Cancelar</Boton>
          </div>
        </form>
      ) : (
        <Boton tamano="sm" variante="secundario" onClick={() => setAbierto(true)} icono={<span aria-hidden="true">✦</span>}>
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
