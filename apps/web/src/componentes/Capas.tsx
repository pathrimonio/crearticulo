import { useId, useState, type ReactNode } from 'react';
import { Tarjeta } from '../flyer/EditorDeFlyer.tsx';
import { Boton } from './ui.tsx';

/** Una parte de lo que se ve (la foto, el nombre, el precio…), con lo que dice ahora. */
export interface Capa {
  clave: string;
  nombre: string;
  valor: string;
  /** Lo que se abre debajo al tocarla (por ejemplo, el campo para cambiarla). */
  detalle?: ReactNode;
  /** Sin detalle: lo que pasa al tocarla (por ejemplo, abrir la herramienta de la foto). */
  alTocar?: () => void;
}

/**
 * Las capas de una presentación (el mosaico del catálogo o la ficha), como en
 * un editor: cada parte en su fila, y al tocarla se cambia ahí mismo.
 */
export function CapasDeLaPresentacion({ nombre, capas }: { nombre: string; capas: Capa[] }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  return (
    <Tarjeta titulo="Capas" resumen={String(capas.length)} abierta>
      <ul aria-label={`Capas de ${nombre}`} className="space-y-1">
        {capas.map((capa) => {
          const expandida = abierta === capa.clave && Boolean(capa.detalle);
          return (
            <li key={capa.clave} className={`rounded-lg ${expandida ? 'bg-white ring-1 ring-stone-300' : ''}`}>
              <button type="button"
                aria-expanded={capa.detalle ? expandida : undefined}
                onClick={() => (capa.detalle ? setAbierta(expandida ? null : capa.clave) : capa.alTocar?.())}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white sm:min-h-9">
                <span className="shrink-0 font-semibold">{capa.nombre}</span>
                <span className="min-w-0 truncate text-xs text-stone-500">{capa.valor}</span>
              </button>
              {expandida && <div className="px-2 pb-2">{capa.detalle}</div>}
            </li>
          );
        })}
      </ul>
    </Tarjeta>
  );
}

/** Un campo para cambiar una capa de texto y guardarla. */
export function CampoDeCapa({ etiqueta, inicial, alGuardar, multilinea = false, ayuda, maximo, modoDeTeclado }: {
  etiqueta: string;
  inicial: string;
  alGuardar: (valor: string) => Promise<void>;
  multilinea?: boolean;
  ayuda?: string;
  maximo?: number;
  modoDeTeclado?: 'decimal' | 'text';
}) {
  const id = useId();
  const [valor, setValor] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tono: 'ok' | 'error'; texto: string } | null>(null);
  async function guardar() {
    setOcupado(true);
    setAviso(null);
    try {
      await alGuardar(valor);
      setAviso({ tono: 'ok', texto: 'Guardado.' });
    } catch (e) {
      setAviso({ tono: 'error', texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }
  const clases = 'w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-base text-stone-900 sm:text-sm';
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-stone-700">{etiqueta}</label>
      {multilinea
        ? <textarea id={id} value={valor} onChange={(e) => setValor(e.target.value)} rows={4} maxLength={maximo} className={clases} />
        : <input id={id} value={valor} onChange={(e) => setValor(e.target.value)} maxLength={maximo} inputMode={modoDeTeclado} className={clases}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardar(); } }} />}
      {ayuda && <p className="text-xs text-stone-500">{ayuda}</p>}
      <div className="flex items-center gap-2">
        <Boton tamano="sm" cargando={ocupado} disabled={valor === inicial} onClick={() => void guardar()}>Guardar</Boton>
        {aviso && <span role={aviso.tono === 'error' ? 'alert' : 'status'} className={`text-xs ${aviso.tono === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>{aviso.texto}</span>}
      </div>
    </div>
  );
}
