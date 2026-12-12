import { useEffect, useMemo, useState } from 'react';
import { DEFINICIONES_DE_ESTILO, type DefinicionDeEstilo, type EstiloCreativo } from '@crearticulo/agents';
import { FOTOS_POR_LOTE, SECCION_NUEVA, SIN_SECCION, fotos, problemaDeFila, type FilaDeLote } from '../loteDeFotos.ts';
import type { CategoriaGuardada } from '../servicio/tipos.ts';
import { Aviso, Boton } from './ui.tsx';

const CAMPO = 'h-10 w-full min-w-0 rounded-lg border-0 bg-white px-2.5 text-base ring-1 ring-black/15 focus:ring-2 focus:ring-stone-900';
const CHIP = 'inline-flex min-h-10 items-center rounded-xl bg-white px-3 text-sm font-medium ring-1 ring-black/15 transition hover:ring-stone-400 disabled:opacity-50';

/** La vista previa de una foto elegida en el teléfono, que se suelta al cerrar. */
function useVistaPrevia(archivo: File | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!archivo || typeof URL.createObjectURL !== 'function') return setUrl(null);
    const u = URL.createObjectURL(archivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [archivo]);
  return url;
}

function Miniatura({ archivo, alt }: { archivo: File | undefined; alt: string }) {
  const url = useVistaPrevia(archivo);
  return url
    ? <img src={url} alt={alt} className="h-14 w-14 shrink-0 rounded-lg object-cover ring-1 ring-black/10" />
    : <span aria-hidden="true" className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-xl text-stone-400 ring-1 ring-black/10">📦</span>;
}

/**
 * Los productos que llegaron juntos a Catalia: por cada uno pregunta qué es,
 * a cuánto lo vende, en qué sección va y si sabe su nombre comercial, y los
 * agrega todos con un toque.
 */
export function TarjetaDeLote({ filas, archivos, secciones, estado, resumen, bloqueo, alCambiar, alQuitar, alVolverAElegir, alAgregar }: {
  filas: FilaDeLote[];
  /** Las fotos de esta visita, por la clave de su fila. */
  archivos: Map<string, File>;
  secciones: CategoriaGuardada[];
  estado?: 'agregando' | 'listo';
  resumen?: string;
  /** Por qué todavía no se pueden agregar productos (null: se puede). */
  bloqueo: string | null;
  alCambiar: (clave: string, cambio: Partial<FilaDeLote>) => void;
  alQuitar: (clave: string) => void;
  alVolverAElegir: (clave: string, archivo: File) => void;
  alAgregar: () => void;
}) {
  const [intento, setIntento] = useState(false);
  if (estado === 'listo') return resumen ? <p className="text-sm text-stone-600">{resumen}</p> : null;
  const agregando = estado === 'agregando';
  const problema = filas.map((f, i) => problemaDeFila(f, i, archivos.has(f.clave))).find(Boolean) ?? null;
  const raices = secciones.filter((c) => c.padre_id === null);
  return (
    <div className="space-y-2">
      <ul aria-label="Productos para agregar" className="space-y-2">
        {filas.map((f, i) => {
          const n = i + 1;
          const archivo = archivos.get(f.clave);
          return (
            <li key={f.clave}>
              <fieldset disabled={agregando} className="space-y-2 rounded-2xl bg-white p-2.5 ring-1 ring-black/10">
                <legend className="sr-only">Producto {n}</legend>
                <div className="flex items-start gap-2">
                  {f.foto ? <Miniatura archivo={archivo} alt={`Foto del producto ${n}`} /> : null}
                  <label className="min-w-0 flex-1 text-xs font-medium text-stone-600">
                    ¿Qué es?
                    <input
                      aria-label={`Nombre del producto ${n}`}
                      value={f.nombre}
                      maxLength={80}
                      placeholder="Ej.: Torta de chocolate"
                      onChange={(e) => alCambiar(f.clave, { nombre: e.target.value })}
                      className={`${CAMPO} mt-0.5`}
                    />
                  </label>
                  {filas.length > 1 && (
                    <button type="button" aria-label={`Quitar el producto ${n}`} onClick={() => alQuitar(f.clave)} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg leading-none text-stone-500 hover:bg-stone-100">×</button>
                  )}
                </div>
                {f.foto && !archivo && (
                  <label className={`${CHIP} cursor-pointer focus-within:ring-2 focus-within:ring-stone-900`}>
                    📷 Elegir de nuevo su foto
                    <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Elegir de nuevo la foto del producto ${n}`} className="sr-only" onChange={(e) => {
                      const elegido = e.target.files?.[0];
                      e.target.value = '';
                      if (elegido) alVolverAElegir(f.clave, elegido);
                    }} />
                  </label>
                )}
                <div className="grid grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)] gap-2">
                  <label className="text-xs font-medium text-stone-600">
                    Precio
                    <input aria-label={`Precio del producto ${n}`} inputMode="decimal" value={f.precio} placeholder="25.50" onChange={(e) => alCambiar(f.clave, { precio: e.target.value })} className={`${CAMPO} mt-0.5`} />
                  </label>
                  <label className="text-xs font-medium text-stone-600">
                    ¿En qué sección va?
                    <select aria-label={`Sección del producto ${n}`} value={f.seccion} onChange={(e) => alCambiar(f.clave, { seccion: e.target.value })} className={`${CAMPO} mt-0.5`}>
                      <option value="" disabled>Elige una</option>
                      {raices.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                      <option value={SECCION_NUEVA}>Otra (escribo el nombre)</option>
                      <option value={SIN_SECCION}>Sin sección por ahora</option>
                    </select>
                  </label>
                </div>
                {f.seccion === SECCION_NUEVA && (
                  <input aria-label={`Nombre de la sección nueva del producto ${n}`} value={f.seccion_nueva} maxLength={60} placeholder="Nombre de la sección, ej.: Postres fríos" onChange={(e) => alCambiar(f.clave, { seccion_nueva: e.target.value })} className={CAMPO} />
                )}
                {f.tipo === 'producto' && (
                  <div role="radiogroup" aria-label={`¿Sabes el nombre comercial del producto ${n}?`} className="space-y-1.5">
                    <p className="text-xs font-medium text-stone-600">¿Sabes su nombre comercial (marca y modelo)?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {([false, true] as const).map((v) => (
                        <button key={String(v)} type="button" role="radio" aria-checked={f.comercial === v} onClick={() => alCambiar(f.clave, { comercial: v, ...(v ? {} : { marca_modelo: '' }) })} className={`${CHIP} ${f.comercial === v ? 'ring-2 ring-stone-900' : ''}`}>
                          {v ? 'Sí, lo sé' : 'No, es propio o no lo sé'}
                        </button>
                      ))}
                    </div>
                    {f.comercial && (
                      <input aria-label={`Marca y modelo del producto ${n}`} value={f.marca_modelo} maxLength={120} placeholder="Ej.: Samsung Galaxy A15" onChange={(e) => alCambiar(f.clave, { marca_modelo: e.target.value })} className={CAMPO} />
                    )}
                  </div>
                )}
              </fieldset>
            </li>
          );
        })}
      </ul>
      {intento && problema && <Aviso tono="atencion" role="alert">{problema}</Aviso>}
      {bloqueo && <Aviso tono="info">{bloqueo}</Aviso>}
      <Boton
        tamano="sm"
        cargando={agregando}
        disabled={Boolean(bloqueo)}
        onClick={() => {
          setIntento(true);
          if (!problema) alAgregar();
        }}
      >
        {agregando ? 'Agregando…' : filas.length === 1 ? 'Agregar el producto' : `Agregar los ${filas.length} productos`}
      </Boton>
    </div>
  );
}

export interface FotoParaEstilo {
  id: string;
  nombre: string;
  foto_url: string | null;
  /** Por qué no puede recibir el estilo ahora, si no puede. */
  motivo: string | null;
}

/**
 * Elegir varias fotos y darles un mismo estilo de foto de catálogo: cada una
 * se crea con IA con su producto tal como es, y queda en el catálogo.
 */
export function TarjetaDeEstilo({ productos, seleccion, estilo, estilos, estado, listos = [], fallidos = [], costo, alCambiar, alCrear }: {
  productos: FotoParaEstilo[];
  seleccion: string[];
  estilo?: EstiloCreativo;
  estilos: { recomendados: DefinicionDeEstilo[]; otros: DefinicionDeEstilo[] };
  estado?: 'creando' | 'listo';
  listos?: string[];
  fallidos?: { id: string; nombre: string; motivo: string }[];
  costo: (fotos: number) => string;
  alCambiar: (seleccion: string[], estilo: EstiloCreativo | undefined) => void;
  alCrear: () => void;
}) {
  const [todos, setTodos] = useState(false);
  const disponibles = productos.filter((p) => !p.motivo);
  const elegidos = useMemo(() => seleccion.filter((id) => disponibles.some((p) => p.id === id)), [seleccion, disponibles]);
  const visibles = todos || (estilo && estilos.otros.some((e) => e.id === estilo)) ? [...estilos.recomendados, ...estilos.otros] : estilos.recomendados;
  if (estado === 'creando' || estado === 'listo') {
    const nombre = estilo ? DEFINICIONES_DE_ESTILO[estilo].nombre : 'el estilo';
    const total = seleccion.length;
    return (
      <div className="space-y-1 text-sm text-stone-600" role="status">
        <p>{estado === 'creando' ? `Creando ${fotos(total)} con ${nombre}: ${listos.length + fallidos.length} de ${total} ${listos.length + fallidos.length === 1 ? 'lista' : 'listas'}.` : `${nombre}: ${fotos(listos.length)} con el mismo estilo.`}</p>
        {fallidos.map((f) => <p key={f.id} className="text-amber-800">{f.nombre}: {f.motivo}</p>)}
      </div>
    );
  }
  const cambiarFoto = (id: string) => alCambiar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id].slice(-FOTOS_POR_LOTE), estilo);
  return (
    <div className="space-y-3">
      {productos.length === 0 ? (
        <p className="text-sm text-stone-600">Todavía no hay fotos. Cuando tu equipo prepare las imágenes de tus productos, aquí podrás darles un mismo estilo.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-600">1. Elige las fotos</p>
            {disponibles.length > 1 && (
              <button type="button" className="text-xs font-semibold text-stone-900 underline underline-offset-2" onClick={() => alCambiar(elegidos.length === Math.min(disponibles.length, FOTOS_POR_LOTE) ? [] : disponibles.slice(0, FOTOS_POR_LOTE).map((p) => p.id), estilo)}>
                {elegidos.length === Math.min(disponibles.length, FOTOS_POR_LOTE) ? 'Quitar todas' : 'Elegir todas'}
              </button>
            )}
          </div>
          <ul aria-label="Fotos para el mismo estilo" className="grid grid-cols-3 gap-2">
            {productos.map((p) => {
              const marcado = elegidos.includes(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={marcado}
                    aria-label={p.motivo ? `${p.nombre} (${p.motivo})` : p.nombre}
                    disabled={Boolean(p.motivo)}
                    onClick={() => cambiarFoto(p.id)}
                    className={`relative block w-full overflow-hidden rounded-xl bg-white text-left ring-1 transition disabled:opacity-50 ${marcado ? 'ring-2 ring-stone-900' : 'ring-black/10 hover:ring-stone-400'}`}
                  >
                    {p.foto_url
                      ? <img src={p.foto_url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                      : <span aria-hidden="true" className="flex aspect-square w-full items-center justify-center bg-stone-100 text-2xl text-stone-400">📦</span>}
                    <span className="block truncate px-1.5 py-1 text-xs">{p.nombre}</span>
                    {p.motivo && <span className="block truncate px-1.5 pb-1 text-[11px] text-stone-500">{p.motivo}</span>}
                    {marcado && <span aria-hidden="true" className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-stone-900 text-xs text-white">✓</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {disponibles.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-stone-600">2. Elige el estilo</p>
          <div role="radiogroup" aria-label="Estilo de foto de catálogo" className="grid grid-cols-2 gap-2">
            {visibles.map((e) => (
              <button key={e.id} type="button" role="radio" aria-checked={estilo === e.id} onClick={() => alCambiar(elegidos, e.id)} className={`rounded-xl bg-white p-2.5 text-left ring-1 transition ${estilo === e.id ? 'ring-2 ring-stone-900' : 'ring-black/10 hover:ring-stone-400'}`}>
                <span className="block text-sm font-semibold">{e.nombre}</span>
                <span className="block text-xs text-stone-600">{e.descripcion}</span>
              </button>
            ))}
          </div>
          {!todos && estilos.otros.length > 0 && visibles.length === estilos.recomendados.length && (
            <button type="button" className={CHIP} onClick={() => setTodos(true)}>Ver más estilos</button>
          )}
          <Boton tamano="sm" disabled={elegidos.length === 0 || !estilo} onClick={alCrear}>
            {elegidos.length === 0 ? 'Elige al menos una foto' : !estilo ? 'Elige un estilo' : `Dar este estilo a ${fotos(elegidos.length)} por ${costo(elegidos.length)}`}
          </Boton>
          <p className="text-xs text-stone-500">Cada foto se crea con IA y tu producto se ve tal como es. Hasta {FOTOS_POR_LOTE} a la vez.</p>
        </div>
      )}
    </div>
  );
}
