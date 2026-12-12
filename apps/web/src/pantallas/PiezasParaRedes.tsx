import { useEffect, useState, type ComponentType } from 'react';
import type { RedesSociales } from '@crearticulo/agents';
import { ETIQUETA_DE_RED, REDES_DEL_NEGOCIO, lineasDeContacto, type LineaDeContacto, type RedSocial } from '@crearticulo/templates';
import type { ProductoExportable } from '@crearticulo/templates/descargas';
import { Aviso, Boton, Girando } from '../componentes/ui.tsx';
import { FORMATO, FORMATOS_DE_PIEZA, type FormatoDePieza } from '../plantillas/formatos.ts';

const PISTA: Record<RedSocial, string> = {
  whatsapp: '999 999 999',
  instagram: '@tunegocio',
  tiktok: '@tunegocio',
  facebook: 'facebook.com/tunegocio',
  web: 'tunegocio.pe',
};

/**
 * US-CRE-15: el WhatsApp y las redes que salen en las piezas y en el PDF. El
 * dueño los ve tal como saldrán y los corrige aquí, sin volver al inicio.
 */
export function ContactosDelNegocio({ redes, alGuardar }: { redes: RedesSociales | null | undefined; alGuardar: (redes: RedesSociales) => Promise<void> }) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState<Record<RedSocial, string>>(() => valores(redes));
  const [direccion, setDireccion] = useState(redes?.direccion ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lineas = lineasDeContacto(redes);

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      const limpias = Object.fromEntries(REDES_DEL_NEGOCIO.map((r) => [r, borrador[r].trim() || undefined]));
      await alGuardar({ ...limpias, direccion: direccion.trim() || undefined } as RedesSociales);
      setEditando(false);
    } catch (e) {
      setError(`No se pudieron guardar tus contactos: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">Tus contactos en las piezas</h3>
          <p className="text-sm text-stone-600">Salen en cada imagen para redes y en el catálogo en PDF, para que te escriban. La dirección sale en tus flyers.</p>
        </div>
        {!editando && (
          <Boton tamano="sm" variante="secundario" onClick={() => { setBorrador(valores(redes)); setDireccion(redes?.direccion ?? ''); setEditando(true); }}>
            {lineas.length > 0 || redes?.direccion ? 'Cambiar contactos' : 'Agregar contactos'}
          </Boton>
        )}
      </div>
      {!editando && (lineas.length > 0 || redes?.direccion ? (
        <ul aria-label="Contactos que salen en las piezas" className="flex flex-wrap gap-2 text-sm">
          {lineas.map((l) => (
            <li key={l.red} className="rounded-full bg-stone-100 px-3 py-1"><span className="font-semibold">{l.etiqueta}</span> {l.texto}</li>
          ))}
          {redes?.direccion && <li className="rounded-full bg-stone-100 px-3 py-1"><span className="font-semibold">Dirección</span> {redes.direccion}</li>}
        </ul>
      ) : (
        <p className="text-sm text-amber-800">Todavía no hay contactos: las piezas salen sin WhatsApp ni redes.</p>
      ))}
      {editando && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {REDES_DEL_NEGOCIO.map((red) => (
              <label key={red} className="etiqueta">{ETIQUETA_DE_RED[red]}
                <input
                  className="campo"
                  value={borrador[red]}
                  placeholder={PISTA[red]}
                  type={red === 'whatsapp' ? 'tel' : 'text'}
                  inputMode={red === 'whatsapp' ? 'tel' : red === 'web' ? 'url' : undefined}
                  autoComplete={red === 'whatsapp' ? 'tel' : 'off'}
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(e) => setBorrador({ ...borrador, [red]: e.target.value })}
                />
              </label>
            ))}
            <label className="etiqueta sm:col-span-2">Dirección del local
              <input
                className="campo"
                value={direccion}
                placeholder="Jr. Ejemplo 123, Lima"
                autoComplete="street-address"
                maxLength={160}
                onChange={(e) => setDireccion(e.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" tamano="sm" cargando={guardando}>Guardar contactos</Boton>
            <Boton tamano="sm" variante="secundario" disabled={guardando} onClick={() => setEditando(false)}>Cancelar</Boton>
          </div>
          {error && <Aviso tono="error" role="alert">{error}</Aviso>}
        </form>
      )}
    </div>
  );
}

function valores(redes: RedesSociales | null | undefined): Record<RedSocial, string> {
  return Object.fromEntries(REDES_DEL_NEGOCIO.map((r) => [r, redes?.[r] ?? ''])) as Record<RedSocial, string>;
}

/**
 * HU08: publicitar un producto suelto. El dueño elige el producto y la medida,
 * ve la pieza al instante con su logo y sus contactos, y la descarga con el
 * texto para acompañarla.
 */
export function PiezasDeUnProducto({ productos, contacto, armar, ocupado, alDescargar, Pie, logoUrl }: {
  productos: ProductoExportable[];
  contacto: LineaDeContacto[];
  armar: (id: string, formato: FormatoDePieza) => Promise<Blob>;
  ocupado: string | null;
  alDescargar: (producto: ProductoExportable, formato: FormatoDePieza) => void;
  Pie: ComponentType<{ titulo: string; texto: string }>;
  /** Al subir o cambiar el logo, la vista previa se vuelve a dibujar. */
  logoUrl?: string | null;
}) {
  const [productoId, setProductoId] = useState(productos[0]?.id ?? '');
  const [formato, setFormato] = useState<FormatoDePieza>('post');
  const [vista, setVista] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const producto = productos.find((p) => p.id === productoId) ?? productos[0];

  useEffect(() => {
    if (!producto) return;
    let vigente = true;
    let url: string | null = null;
    setVista(null);
    setError(null);
    armar(producto.id, formato)
      .then((blob) => {
        if (!vigente) return;
        url = URL.createObjectURL(blob);
        setVista(url);
      })
      .catch((e: Error) => vigente && setError(`No pudimos armar la vista previa: ${e.message}`));
    return () => {
      vigente = false;
      if (url) URL.revokeObjectURL(url);
    };
    // armar cambia en cada render del padre; la vista depende del producto, el formato, los contactos y el logo.
  }, [producto?.id, formato, contacto.map((l) => l.texto).join('|'), logoUrl]);

  if (!producto) return null;
  const { ancho, alto } = FORMATO[formato];
  const clave = `pieza-${producto.id}-${formato}`;
  return (
    <section aria-label="Publicita un producto" className="space-y-4 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Publicita un producto</h3>
        <p className="text-sm text-stone-600">Elige el producto y la medida. La pieza lleva tu logo y tus contactos, lista para publicar.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <label className="etiqueta">Producto o servicio
            <select className="campo" value={producto.id} onChange={(e) => setProductoId(e.target.value)}>
              {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Medida</legend>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {FORMATOS_DE_PIEZA.map((f) => (
                <label key={f} className={`cursor-pointer rounded-xl p-3 text-sm ring-1 ${f === formato ? 'bg-stone-900 text-white ring-stone-900' : 'bg-stone-50 ring-stone-200 hover:bg-stone-100'}`}>
                  <input type="radio" name="formato-de-pieza" value={f} checked={f === formato} onChange={() => setFormato(f)} className="sr-only" />
                  <span className="block font-semibold">{FORMATO[f].nombre}</span>
                  <span className={`block text-xs ${f === formato ? 'text-stone-300' : 'text-stone-500'}`}>{FORMATO[f].detalle}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Boton cargando={ocupado === clave} disabled={ocupado !== null || !vista} onClick={() => alDescargar(producto, formato)} className="w-full sm:w-auto">
            {ocupado === clave ? 'Armando…' : `Descargar ${FORMATO[formato].nombre.toLowerCase()} (JPG)`}
          </Boton>
          <Pie titulo={`Texto para ${producto.nombre}`} texto={producto.pie} />
        </div>
        <figure className="flex items-start justify-center rounded-2xl bg-stone-100 p-3">
          <div className="w-full" style={{ maxWidth: formato === 'historia' ? 300 : 460, aspectRatio: `${ancho} / ${alto}` }}>
            {vista ? (
              <img src={vista} alt={`${FORMATO[formato].nombre} de ${producto.nombre}`} className="h-full w-full rounded-lg object-contain shadow-sm" />
            ) : error ? (
              <Aviso tono="error" role="alert">{error}</Aviso>
            ) : (
              <p className="flex h-full items-center justify-center gap-2 text-sm text-stone-500"><Girando /> Armando la vista previa…</p>
            )}
          </div>
        </figure>
      </div>
    </section>
  );
}
