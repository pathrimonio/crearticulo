import { useEffect, useMemo, useState } from 'react';
import {
  describirErrores,
  edicionManualDisponible,
  edicionOfrecidaTrasRechazos,
  ESTILO_DE_PRESENTACION,
  paletaConColores,
  sePuedeQuitarColor,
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
import { Aviso, Boton } from '../componentes/ui.tsx';
import { coloresDelLogo } from '../plantillas/coloresDelLogo.ts';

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

/** Para qué sirve cada color, en palabras simples. */
const USO_DEL_COLOR: Record<PropuestaMarca['paleta'][number]['rol'], string> = {
  primario: 'Color principal',
  secundario: 'Color de apoyo',
  acento: 'Para destacar',
  fondo: 'Para el fondo',
  texto: 'Para las letras',
  apoyo: 'Color de apoyo',
};

/** Muestra de la marca: paleta, tipografías, tono, y la marca aplicada a una página y una ficha (HU03). */
function Muestra({ negocio, marca }: { negocio: NegocioGuardado; marca: PropuestaMarca }) {
  return (
    <ConMarca marca={marca} className="space-y-6 rounded-2xl p-5 shadow-sm ring-1 ring-black/10 sm:p-8">
      <div className="flex flex-wrap gap-3" aria-label="Paleta">
        {marca.paleta.map((color) => (
          <div key={`${color.rol}-${color.hex}`} className="w-24 text-xs">
            <div title={color.hex} className="h-16 rounded-xl shadow-sm ring-1 ring-black/10" style={{ background: color.hex }} />
            <p className="mt-1 font-semibold">{color.nombre}</p>
            <p className="opacity-70">{USO_DEL_COLOR[color.rol]}</p>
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

/**
 * HU05 y lienzo FIA-2026-6808: el dueño ajusta la marca a mano, desde cualquier
 * propuesta y antes de aprobarla, con vista previa en vivo.
 */
function EditorManual({ negocio, base, alGuardar, alCancelar }: {
  negocio: NegocioGuardado;
  base: PropuestaMarca;
  alGuardar: (m: PropuestaMarca) => Promise<void>;
  alCancelar: () => void;
}) {
  const [marca, setMarca] = useState<PropuestaMarca>(base);
  const [errores, setErrores] = useState<string[]>([]);
  const lectura = useMemo(() => PropuestaMarca.safeParse(marca), [marca]);
  // Los colores del logo, para armar la paleta con ellos en un toque.
  const [coloresLogo, setColoresLogo] = useState<string[]>([]);
  useEffect(() => {
    let vigente = true;
    void coloresDelLogo(negocio.logo_url).then((c) => { if (vigente) setColoresLogo(c); });
    return () => { vigente = false; };
  }, [negocio.logo_url]);

  async function guardar() {
    if (!lectura.success) {
      setErrores(describirErrores(lectura.error));
      return;
    }
    await alGuardar(lectura.data);
  }

  return (
    <section aria-label="Editar la marca a mano" className="space-y-5 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/10 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Ajústala a tu gusto</h2>
        <p className="text-sm text-stone-600">Cada cambio se ve al instante en la muestra de abajo.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {marca.paleta.map((color, i) => (
          <div key={i} className="flex items-center gap-2 rounded-xl bg-stone-50 p-2 text-sm ring-1 ring-stone-200">
            <input
              type="color"
              className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
              aria-label={`Color ${color.nombre}`}
              value={color.hex}
              onChange={(e) => setMarca({ ...marca, paleta: marca.paleta.map((c, j) => (j === i ? { ...c, hex: e.target.value.toUpperCase() } : c)) })}
            />
            <select
              aria-label={`Uso del color ${color.nombre}`}
              value={color.rol}
              onChange={(e) => setMarca({ ...marca, paleta: marca.paleta.map((c, j) => (j === i ? { ...c, rol: e.target.value as typeof c.rol } : c)) })}
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5"
            >
              {ROLES_DE_COLOR.map((rol) => <option key={rol} value={rol}>{rol}</option>)}
            </select>
            {sePuedeQuitarColor(marca.paleta, i) && (
              <button
                type="button"
                className="shrink-0 rounded-lg px-2 py-1 text-stone-400 hover:bg-red-50 hover:text-red-700"
                aria-label={`Quitar el color ${color.nombre}`}
                title="Quitar este color"
                onClick={() => setMarca({ ...marca, paleta: marca.paleta.filter((_, j) => j !== i) })}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      {coloresLogo.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-3 text-sm ring-1 ring-stone-200">
          <span className="flex -space-x-1" aria-hidden="true">
            {coloresLogo.map((c) => <span key={c} className="h-6 w-6 rounded-full ring-2 ring-white" style={{ background: c }} />)}
          </span>
          <span className="min-w-0 flex-1 text-stone-700">Los colores de tu logo</span>
          <Boton variante="secundario" tamano="sm" onClick={() => setMarca(paletaConColores(marca, coloresLogo))}>
            Usar los colores de mi logo
          </Boton>
        </div>
      )}
      {marca.paleta.length > 4 && (
        <p className="ayuda -mt-2">El primario, el fondo y el texto se quedan. Los demás colores los puedes quitar con la ✕.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {(['titulos', 'cuerpo'] as const).map((uso) => (
          <label key={uso} className="etiqueta">{uso === 'titulos' ? 'Tipografía de títulos' : 'Tipografía del texto'}
            <select
              className="campo"
              value={marca.tipografias[uso]}
              onChange={(e) => setMarca({ ...marca, tipografias: { ...marca.tipografias, [uso]: e.target.value as Tipografia } })}
            >
              {TIPOGRAFIAS_DISPONIBLES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        ))}
      </div>
      <label className="etiqueta">Cómo se presentan tus fichas
        <select
          className="campo"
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
      <label className="etiqueta">Tono de voz
        <textarea className="campo" rows={2} value={marca.tono_voz} onChange={(e) => setMarca({ ...marca, tono_voz: e.target.value })} />
      </label>
      {(errores.length > 0 || !lectura.success) && (
        <ul role="alert" className="space-y-1 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
          {(errores.length > 0 ? errores : describirErrores(lectura.error!)).map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <Muestra negocio={negocio} marca={marca} />
      <div className="flex flex-wrap gap-3">
        <Boton onClick={guardar} disabled={!lectura.success} tamano="lg">
          Usar mi versión
        </Boton>
        <Boton variante="secundario" tamano="lg" onClick={alCancelar}>Cancelar</Boton>
      </div>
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
  const tresRechazos = situacion.ejecucion ? edicionOfrecidaTrasRechazos(situacion.ejecucion) : false;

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
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500">Lo que propone tu equipo</p>
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Versiones de tu marca">
        {[...versiones].reverse().map((m) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={m.id === elegida.id}
            type="button"
            onClick={() => setElegidaId(m.id)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition ${m.id === elegida.id ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-700 ring-stone-300 hover:ring-stone-500'}`}
          >
            Versión {m.version}{m.origen === 'manual' ? ' (tuya)' : ''} · {ESTADO_DE_VERSION[m.estado]}
          </button>
        ))}
        </div>
      </div>

      <div className="space-y-1">
        <h2 className="text-2xl font-bold sm:text-3xl">{elegida.estilo}</h2>
        <p className="max-w-3xl text-stone-700">{elegida.justificacion}</p>
        {elegida.feedback && <p className="text-sm text-stone-500">Tu comentario: “{elegida.feedback}”</p>}
      </div>

      {!editando && <Muestra negocio={negocio} marca={propuestaDe(elegida)} />}

      {esperaAlDueno && pendiente && elegida.id === pendiente.id && !editando && (
        <div className="sticky bottom-3 z-10 space-y-3 rounded-2xl bg-white/95 p-4 shadow-lg ring-1 ring-black/10 backdrop-blur sm:p-5">
          {!pidiendoCambios ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-stone-700 sm:mr-auto"><span className="font-semibold text-stone-900">¿Te representa?</span> Al aprobarla, escribimos tus fichas con esta identidad.</p>
              {manual && (
                <Boton variante="secundario" disabled={ocupado} onClick={() => setEditando(true)}>
                  Ajustar a mano
                </Boton>
              )}
              {!tresRechazos && (
                <Boton variante="secundario" disabled={ocupado} onClick={() => setPidiendoCambios(true)}>
                  Pedir cambios
                </Boton>
              )}
              <Boton cargando={ocupado} onClick={() => hacer(() => servicio.aprobarMarca(negocio.id, pendiente.id))}>
                Aprobar esta marca
              </Boton>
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
              <label className="etiqueta">¿Qué te gustaría cambiar?
                <textarea className="campo" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Por ejemplo: algo menos marrón, más fresco" />
              </label>
              <div className="flex flex-wrap gap-3">
                <Boton type="submit" cargando={ocupado}>Enviar comentario</Boton>
                <Boton variante="fantasma" onClick={() => setPidiendoCambios(false)}>Cancelar</Boton>
              </div>
            </form>
          )}
        </div>
      )}

      {tresRechazos && esperaAlDueno && !pendiente && !editando && (
        <div className="space-y-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <p>Ya van 3 versiones. ¿Prefieres ajustarla tú? Partes de la versión que más te guste y ves el resultado al instante.</p>
          <div className="flex flex-wrap gap-3">
            <Boton onClick={() => setEditando(true)}>Editar la marca a mano</Boton>
            <Boton variante="secundario" cargando={ocupado} onClick={() => hacer(() => servicio.pedirOtraPropuesta(negocio.id))}>Pedir otra propuesta</Boton>
          </div>
        </div>
      )}

      {editando && (
        <EditorManual
          negocio={negocio}
          base={propuestaDe(elegida)}
          alGuardar={(m) => hacer(() => servicio.guardarMarcaManual(negocio.id, m))}
          alCancelar={() => setEditando(false)}
        />
      )}

      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
    </div>
  );
}
