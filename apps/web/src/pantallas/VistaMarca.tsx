import { useEffect, useMemo, useState } from 'react';
import {
  describirErrores,
  edicionManualDisponible,
  ESTILO_DE_PRESENTACION,
  ESTILOS_DE_PRESENTACION,
  presentacionDe,
  PropuestaMarca,
  ROLES_DE_COLOR,
  TIPOGRAFIAS_DISPONIBLES,
  type Marca,
  type Tipografia,
} from '@crearticulo/agents';
import { ConMarca } from '../plantillas/Marca.tsx';
import { FichaEjemplo } from '../plantillas/FichaEjemplo.tsx';
import { PaginaCatalogo } from '../plantillas/PaginaCatalogo.tsx';
import type { NegocioGuardado, Servicio, Situacion } from '../servicio/tipos.ts';

const ESTADO_DE_VERSION = { propuesta: 'por revisar', aprobada: 'aprobada', rechazada: 'con cambios pedidos' } as const;

function propuestaDe(marca: Marca): PropuestaMarca {
  const { paleta, tipografias, tono_voz, estilo, justificacion, presentacion } = marca;
  return { paleta, tipografias, tono_voz, estilo: estilo ?? '', justificacion: justificacion ?? '', presentacion: presentacion ?? null };
}

/** Cómo se verán las fichas: el estilo que eligió el Estratega para el rubro y por qué. */
function PresentacionElegida({ negocio, marca }: { negocio: NegocioGuardado; marca: PropuestaMarca }) {
  const presentacion = presentacionDe(marca, negocio.rubro);
  return (
    <p className="text-sm">
      <span className="font-semibold">Tus fichas: {ESTILO_DE_PRESENTACION[presentacion.estilo].nombre}.</span>{' '}
      <span className="opacity-80">{presentacion.motivo}</span>
    </p>
  );
}

/** Muestra de la marca: paleta, tipografías, tono, y la marca aplicada a una página y una ficha (HU03). */
function Muestra({ negocio, marca }: { negocio: NegocioGuardado; marca: PropuestaMarca }) {
  return (
    <ConMarca marca={marca} className="space-y-6 rounded-xl p-6">
      <div className="flex flex-wrap gap-3" aria-label="Paleta">
        {marca.paleta.map((color) => (
          <div key={`${color.rol}-${color.hex}`} className="w-24 text-xs">
            <div className="h-14 rounded-md ring-1 ring-black/10" style={{ background: color.hex }} />
            <p className="mt-1 font-semibold">{color.nombre}</p>
            <p className="opacity-70">{color.rol} · {color.hex}</p>
          </div>
        ))}
      </div>
      <p className="text-sm">
        <span style={{ fontFamily: 'var(--fuente-titulos)' }} className="text-lg font-bold">{marca.tipografias.titulos}</span>
        {' '}para títulos y <span className="font-semibold">{marca.tipografias.cuerpo}</span> para el texto.
      </p>
      <PresentacionElegida negocio={negocio} marca={marca} />
      <FichaEjemplo negocio={negocio} marca={marca} />
      <div className="max-w-xl">
        <PaginaCatalogo negocio={negocio} />
      </div>
    </ConMarca>
  );
}

/** HU05: tras 3 rechazos, el dueño puede ajustar la marca a mano con vista previa en vivo. */
function EditorManual({ negocio, base, alGuardar }: {
  negocio: NegocioGuardado;
  base: PropuestaMarca;
  alGuardar: (m: PropuestaMarca) => Promise<void>;
}) {
  const [marca, setMarca] = useState<PropuestaMarca>(base);
  const [errores, setErrores] = useState<string[]>([]);
  const lectura = useMemo(() => PropuestaMarca.safeParse(marca), [marca]);

  async function guardar() {
    if (!lectura.success) {
      setErrores(describirErrores(lectura.error));
      return;
    }
    await alGuardar(lectura.data);
  }

  return (
    <section aria-label="Editar la marca a mano" className="space-y-4 rounded-lg bg-white p-4 ring-1 ring-stone-200">
      <h2 className="text-xl font-semibold">Ajústala a tu gusto</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {marca.paleta.map((color, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <input
              type="color"
              aria-label={`Color ${color.nombre}`}
              value={color.hex}
              onChange={(e) => setMarca({ ...marca, paleta: marca.paleta.map((c, j) => (j === i ? { ...c, hex: e.target.value.toUpperCase() } : c)) })}
            />
            <select
              aria-label={`Uso del color ${color.nombre}`}
              value={color.rol}
              onChange={(e) => setMarca({ ...marca, paleta: marca.paleta.map((c, j) => (j === i ? { ...c, rol: e.target.value as typeof c.rol } : c)) })}
              className="rounded border border-stone-300 px-1"
            >
              {ROLES_DE_COLOR.map((rol) => <option key={rol} value={rol}>{rol}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['titulos', 'cuerpo'] as const).map((uso) => (
          <label key={uso} className="block text-sm">{uso === 'titulos' ? 'Tipografía de títulos' : 'Tipografía del texto'}
            <select
              className="mt-1 block w-full rounded border border-stone-300 px-2 py-1"
              value={marca.tipografias[uso]}
              onChange={(e) => setMarca({ ...marca, tipografias: { ...marca.tipografias, [uso]: e.target.value as Tipografia } })}
            >
              {TIPOGRAFIAS_DISPONIBLES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        ))}
      </div>
      <label className="block text-sm">Cómo se presentan tus fichas
        <select
          className="mt-1 block w-full rounded border border-stone-300 px-2 py-1"
          value={presentacionDe(marca, negocio.rubro).estilo}
          onChange={(e) => {
            const estilo = e.target.value as (typeof ESTILOS_DE_PRESENTACION)[number];
            const actual = presentacionDe(marca, negocio.rubro);
            setMarca({ ...marca, presentacion: { ...actual, estilo, motivo: `Elegida por ti: ${ESTILO_DE_PRESENTACION[estilo].descripcion}` } });
          }}
        >
          {ESTILOS_DE_PRESENTACION.map((e) => <option key={e} value={e}>{ESTILO_DE_PRESENTACION[e].nombre}</option>)}
        </select>
      </label>
      <label className="block text-sm">Tono de voz
        <textarea className="mt-1 block w-full rounded border border-stone-300 px-2 py-1" rows={2} value={marca.tono_voz} onChange={(e) => setMarca({ ...marca, tono_voz: e.target.value })} />
      </label>
      {(errores.length > 0 || !lectura.success) && (
        <ul role="alert" className="space-y-1 text-sm text-red-800">
          {(errores.length > 0 ? errores : describirErrores(lectura.error!)).map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <Muestra negocio={negocio} marca={marca} />
      <button type="button" onClick={guardar} disabled={!lectura.success} className="rounded-md bg-stone-900 px-4 py-2 font-semibold text-white disabled:opacity-50">
        Usar mi versión
      </button>
    </section>
  );
}

/** HU03, HU04 y HU05: ver la marca aplicada, aprobarla o pedir cambios. */
export function VistaMarca({ servicio, negocio, situacion }: { servicio: Servicio; negocio: NegocioGuardado; situacion: Situacion }) {
  const versiones = [...situacion.marcas].sort((a, b) => b.version - a.version);
  const pendiente = versiones.find((m) => m.estado === 'propuesta') ?? null;
  const [elegidaId, setElegidaId] = useState<string | null>(pendiente?.id ?? null);
  const [comentario, setComentario] = useState('');
  const [pidiendoCambios, setPidiendoCambios] = useState(false);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // Cuando llega una versión nueva, se muestra esa.
  useEffect(() => { if (pendiente) setElegidaId(pendiente.id); }, [pendiente?.id]);

  const elegida = versiones.find((m) => m.id === elegidaId) ?? pendiente ?? versiones[0];
  const esperaAlDueno = situacion.ejecucion?.estado === 'espera_dueno' && situacion.ejecucion.etapa === 'aprobacion_marca';
  const manual = situacion.ejecucion ? edicionManualDisponible(situacion.ejecucion) : false;

  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError('');
    try {
      await accion();
      setComentario('');
      setPidiendoCambios(false);
      setEditando(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!elegida) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Versiones de tu marca">
        {[...versiones].reverse().map((m) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={m.id === elegida.id}
            type="button"
            onClick={() => setElegidaId(m.id)}
            className={`rounded-full px-3 py-1 text-sm ring-1 ${m.id === elegida.id ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white ring-stone-300'}`}
          >
            Versión {m.version}{m.origen === 'manual' ? ' (tuya)' : ''} · {ESTADO_DE_VERSION[m.estado]}
          </button>
        ))}
      </div>

      <div className="space-y-1">
        <h2 className="text-2xl font-bold">{elegida.estilo}</h2>
        <p className="text-stone-700">{elegida.justificacion}</p>
        {elegida.feedback && <p className="text-sm text-stone-500">Tu comentario: “{elegida.feedback}”</p>}
      </div>

      <Muestra negocio={negocio} marca={propuestaDe(elegida)} />

      {esperaAlDueno && pendiente && elegida.id === pendiente.id && !manual && (
        <div className="space-y-3 rounded-lg bg-white p-4 ring-1 ring-stone-200">
          {!pidiendoCambios ? (
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={ocupado} onClick={() => hacer(() => servicio.aprobarMarca(negocio.id, pendiente.id))} className="rounded-md bg-stone-900 px-4 py-2 font-semibold text-white">
                Aprobar esta marca
              </button>
              <button type="button" disabled={ocupado} onClick={() => setPidiendoCambios(true)} className="rounded-md px-4 py-2 font-semibold ring-1 ring-stone-300">
                Pedir cambios
              </button>
            </div>
          ) : (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!comentario.trim()) { setError('Cuéntanos qué te gustaría cambiar'); return; }
                void hacer(() => servicio.rechazarMarca(negocio.id, pendiente.id, comentario));
              }}
            >
              <label className="block">¿Qué te gustaría cambiar?
                <textarea className="mt-1 block w-full rounded-md border border-stone-300 px-3 py-2" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Por ejemplo: algo menos marrón, más fresco" />
              </label>
              <div className="flex gap-3">
                <button type="submit" disabled={ocupado} className="rounded-md bg-stone-900 px-4 py-2 font-semibold text-white">Enviar comentario</button>
                <button type="button" onClick={() => setPidiendoCambios(false)} className="px-4 py-2">Cancelar</button>
              </div>
            </form>
          )}
        </div>
      )}

      {manual && esperaAlDueno && !pendiente && !editando && (
        <div className="space-y-3 rounded-lg bg-amber-50 p-4 ring-1 ring-amber-200">
          <p>Ya van 3 versiones. ¿Prefieres ajustarla tú? Partes de la versión que más te guste y ves el resultado al instante.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setEditando(true)} className="rounded-md bg-stone-900 px-4 py-2 font-semibold text-white">Editar la marca a mano</button>
            <button type="button" disabled={ocupado} onClick={() => hacer(() => servicio.pedirOtraPropuesta(negocio.id))} className="rounded-md px-4 py-2 font-semibold ring-1 ring-stone-300">Pedir otra propuesta</button>
          </div>
        </div>
      )}

      {editando && (
        <EditorManual negocio={negocio} base={propuestaDe(elegida)} alGuardar={(m) => hacer(() => servicio.guardarMarcaManual(negocio.id, m))} />
      )}

      {manual && esperaAlDueno && pendiente && elegida.id === pendiente.id && (
        <div className="flex gap-3">
          <button type="button" disabled={ocupado} onClick={() => hacer(() => servicio.aprobarMarca(negocio.id, pendiente.id))} className="rounded-md bg-stone-900 px-4 py-2 font-semibold text-white">
            Aprobar esta marca
          </button>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
