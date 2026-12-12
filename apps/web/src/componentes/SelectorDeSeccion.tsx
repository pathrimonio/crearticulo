import { useId, useState } from 'react';
import { LARGO_DE_SECCION, type CategoriaGuardada } from '../servicio/tipos.ts';

const OTRA = '__otra__';

/**
 * La sección del catálogo de un producto: todas las secciones y subcategorías,
 * y "Otra…" para escribir el nombre de una sección nueva y mover ahí el producto.
 */
export function SelectorDeSeccion({ valor, opciones, nombreDe, alMover, alCrear, etiqueta = 'Sección', compacto = false }: {
  valor: string | null;
  /** Secciones en orden y, dentro de cada una, sus subcategorías. */
  opciones: CategoriaGuardada[];
  /** "Tortas › Heladas" para una subcategoría. */
  nombreDe: (categoria: CategoriaGuardada) => string;
  alMover: (categoriaId: string) => Promise<void>;
  /** Crea la sección y mueve el producto ahí. */
  alCrear: (nombre: string) => Promise<void>;
  etiqueta?: string;
  /** En las capas del editor: la etiqueta arriba y el campo a lo ancho. */
  compacto?: boolean;
}) {
  const [escribiendo, setEscribiendo] = useState(false);
  const [nombre, setNombre] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError(null);
    try {
      await accion();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function crear(evento: React.FormEvent) {
    evento.preventDefault();
    if (await hacer(() => alCrear(nombre))) {
      setEscribiendo(false);
      setNombre('');
    }
  }

  const campo = compacto
    ? 'w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-base font-normal text-stone-900 sm:text-sm'
    : 'rounded-md border border-stone-300 bg-white px-2 py-1';

  return (
    <div className={compacto ? 'space-y-2' : 'flex flex-wrap items-center gap-2'}>
      <label className={compacto ? 'block space-y-1 text-xs font-semibold text-stone-700' : 'flex items-center gap-2'}>
        {etiqueta}
        <select
          value={escribiendo ? OTRA : valor ?? ''}
          disabled={ocupado}
          onChange={(e) => {
            if (e.target.value === OTRA) {
              setEscribiendo(true);
              setError(null);
              return;
            }
            setEscribiendo(false);
            void hacer(() => alMover(e.target.value));
          }}
          className={campo}
        >
          {!valor && <option value="">Sin sección</option>}
          {opciones.map((c) => <option key={c.id} value={c.id}>{nombreDe(c)}</option>)}
          <option value={OTRA}>Otra…</option>
        </select>
      </label>
      {escribiendo && (
        <form onSubmit={(e) => void crear(e)} aria-label="Sección nueva" className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-nombre`} className="sr-only">Nombre de la sección nueva</label>
          <input
            id={`${id}-nombre`}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={LARGO_DE_SECCION}
            placeholder="Nombre de la sección nueva"
            autoFocus
            className={`${campo} min-w-0 flex-1`}
          />
          <button type="submit" disabled={ocupado} className="min-h-11 rounded-md bg-stone-900 px-3 py-1.5 text-sm font-semibold text-white sm:min-h-9">Crear sección</button>
          <button type="button" onClick={() => { setEscribiendo(false); setNombre(''); setError(null); }} className="min-h-11 rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ring-stone-300 sm:min-h-9">Cancelar</button>
        </form>
      )}
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </div>
  );
}
