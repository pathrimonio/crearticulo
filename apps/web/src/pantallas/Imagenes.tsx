import { useState } from 'react';
import { ETAPAS, motivoDeEspera, piezasPorDecidir, textoDePreferenciasUsadas, type DecisionDePieza } from '@crearticulo/agents';
import { ConMarca } from '../plantillas/Marca.tsx';
import { PiezaProducto } from '../plantillas/PiezaProducto.tsx';
import type { NegocioGuardado, PiezaGuardada, ProductoGuardado, Servicio, Situacion } from '../servicio/tipos.ts';

const ORIGEN: Record<string, string> = {
  agente: 'Propuesta del Diseñador',
  original: 'Tu foto original',
  respaldo: 'Tu foto original',
  sin_foto: 'Sin foto',
};

function TarjetaDePieza({ pieza, producto, moneda, rehaciendo, decidible, alDecidir }: {
  pieza: PiezaGuardada | null;
  producto: ProductoGuardado;
  moneda: string;
  rehaciendo: boolean;
  decidible: boolean;
  alDecidir: (decision: DecisionDePieza, comentario?: string) => Promise<void>;
}) {
  const [pidiendo, setPidiendo] = useState(false);
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decidir(decision: DecisionDePieza, texto?: string) {
    setOcupado(true);
    setError(null);
    try {
      await alDecidir(decision, texto);
      setPidiendo(false);
      setComentario('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!pieza) {
    return (
      <article aria-label={producto.nombre} className="space-y-2 rounded-lg bg-white p-3 ring-1 ring-stone-200">
        <div className="flex aspect-square items-center justify-center rounded-md bg-stone-100 text-sm text-stone-500">Preparando…</div>
        <h3 className="font-semibold">{producto.nombre}</h3>
      </article>
    );
  }

  const { composicion } = pieza;
  const estado = rehaciendo
    ? { texto: 'Preparando otra versión', clase: 'bg-stone-100 text-stone-700' }
    : pieza.aprobada === true
      ? { texto: 'Aprobada', clase: 'bg-green-100 text-green-800' }
      : pieza.aprobada === false
        ? { texto: 'Pediste otra', clase: 'bg-stone-100 text-stone-700' }
        : { texto: 'Por revisar', clase: 'bg-amber-100 text-amber-900' };

  return (
    <article aria-label={producto.nombre} className="space-y-2 rounded-lg bg-white p-3 ring-1 ring-stone-200">
      <PiezaProducto producto={producto} composicion={composicion} moneda={moneda} />
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold leading-tight">{producto.nombre}</h3>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${estado.clase}`}>{estado.texto}</span>
      </div>
      <p className="text-sm text-stone-600">
        <span className="font-medium">{ORIGEN[composicion.origen]}.</span> {composicion.motivo ?? composicion.nota}
      </p>
      {composicion.preferencias && (
        <p className="text-xs text-stone-500">{textoDePreferenciasUsadas(composicion.preferencias)}</p>
      )}
      {composicion.avisos.length > 0 && (
        <ul className="space-y-1 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
          {composicion.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}
        </ul>
      )}
      {decidible && !rehaciendo && (
        <div className="flex flex-wrap gap-2">
          {pieza.aprobada !== true && (
            <button type="button" disabled={ocupado} onClick={() => void decidir('aprobar')} className="rounded-md bg-stone-900 px-3 py-1 text-sm font-semibold text-white">
              Aprobar
            </button>
          )}
          {composicion.origen === 'agente' && (
            <button type="button" disabled={ocupado} onClick={() => void decidir('usar_original')} className="rounded-md px-3 py-1 text-sm ring-1 ring-stone-300">
              Usar mi foto original
            </button>
          )}
          {!pidiendo && composicion.origen !== 'sin_foto' && (
            <button type="button" disabled={ocupado} onClick={() => setPidiendo(true)} className="rounded-md px-3 py-1 text-sm ring-1 ring-stone-300">
              Pedir otra
            </button>
          )}
        </div>
      )}
      {pidiendo && (
        <form
          className="space-y-2"
          aria-label={`Pedir otra imagen de ${producto.nombre}`}
          onSubmit={(e) => { e.preventDefault(); void decidir('pedir_otra', comentario); }}
        >
          <label className="block text-sm font-medium">
            ¿Qué cambiarías?
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              rows={2}
              placeholder="Por ejemplo: que se vea la torta entera, con un fondo más claro"
              className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1"
            />
          </label>
          <p className="text-xs text-stone-500">
            Lo tendremos en cuenta también en las próximas imágenes de {producto.tipo === 'servicio' ? 'servicios' : 'productos'} como este.
          </p>
          <div className="flex gap-2">
            <button type="submit" disabled={ocupado || !comentario.trim()} className="rounded-md bg-stone-900 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">
              Pedir otra versión
            </button>
            <button type="button" onClick={() => setPidiendo(false)} className="rounded-md px-3 py-1 text-sm ring-1 ring-stone-300">Cancelar</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </article>
  );
}

/**
 * HU07 y HU09 (interfaz FIA-5): las imágenes que preparó el Diseñador, una
 * por producto. El dueño aprueba cada una, vuelve a su foto original o pide
 * otra con un comentario. El catálogo se arma cuando decidió todas.
 */
export function Imagenes({ servicio, negocio, situacion }: { servicio: Servicio; negocio: NegocioGuardado; situacion: Situacion }) {
  const { ejecucion, piezas, pasos } = situacion;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  if (!aprobada || !ejecucion) return null;

  const etapa = ETAPAS.indexOf(ejecucion.etapa);
  const enRevision = ejecucion.etapa === 'revision_imagenes';
  const revisadas = etapa > ETAPAS.indexOf('revision_imagenes');
  const espera = motivoDeEspera(ejecucion) === 'revisar_imagenes';
  const piezaDe = (productoId: string) => piezas.find((p) => p.producto_id === productoId) ?? null;
  const rehaciendo = (productoId: string) => pasos.some((p) =>
    p.agente === 'disenador' && p.producto_id === productoId && (p.estado === 'en_cola' || p.estado === 'trabajando'));
  const enCamino = negocio.productos.filter((p) => rehaciendo(p.id)).length;
  const porDecidir = piezasPorDecidir(piezas);
  const sinDecidir = piezas.filter((p) => p.aprobada === null).length;

  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Imágenes" className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-2xl font-semibold">Tus imágenes</h2>
        <p className="text-stone-600">
          {enRevision || revisadas
            ? `${piezas.length - porDecidir} de ${negocio.productos.length} aprobadas`
            : `${piezas.length} de ${negocio.productos.length} listas`}
          . Usamos siempre tu foto original: solo cambiamos el encuadre, la luz y el fondo de tu marca.
        </p>
      </header>

      {espera && (
        <div className="space-y-2 rounded-lg bg-stone-900 p-4 text-white">
          <p className="font-semibold">Las imágenes están listas para que las revises.</p>
          <p className="text-sm text-stone-200">
            {porDecidir > 0
              ? `Falta decidir ${porDecidir} ${porDecidir === 1 ? 'imagen' : 'imágenes'}${enCamino > 0 ? `, y estamos preparando ${enCamino} que pediste cambiar` : ''}.`
              : 'Ya decidiste todas. Con eso armamos tu catálogo.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {sinDecidir > 0 && (
              <button type="button" disabled={ocupado} onClick={() => void hacer(() => servicio.aprobarTodasLasPiezas(negocio.id))}
                className="rounded-md px-4 py-2 font-semibold ring-1 ring-white/60">
                Aprobar las {sinDecidir} que faltan
              </button>
            )}
            <button type="button" disabled={ocupado || porDecidir > 0 || enCamino > 0} onClick={() => void hacer(() => servicio.imagenesRevisadas(negocio.id))}
              className="rounded-md bg-white px-4 py-2 font-semibold text-stone-900 disabled:opacity-50">
              Armar el catálogo
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        </div>
      )}

      {revisadas && (
        <p role="status" className="rounded-lg bg-green-50 p-4 ring-1 ring-green-200">
          Aprobaste las imágenes. Con ellas armamos tus descargas: el catálogo en PDF, una imagen por producto y la lista en Excel.
        </p>
      )}

      <ConMarca marca={aprobada}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {negocio.productos.map((producto) => (
            <TarjetaDePieza
              key={producto.id}
              pieza={piezaDe(producto.id)}
              producto={producto}
              moneda={negocio.moneda}
              rehaciendo={rehaciendo(producto.id)}
              decidible={enRevision}
              alDecidir={(decision, comentario) => servicio.decidirPieza(negocio.id, piezaDe(producto.id)!.id, decision, comentario)}
            />
          ))}
        </div>
      </ConMarca>
    </section>
  );
}
