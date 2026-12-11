import { useMemo, useState } from 'react';
import { strToU8, zipSync } from 'fflate';
import {
  composicionOriginal,
  composicionSinFoto,
  datosPorConfirmar,
  puedeExportar,
  type Composicion,
  type TipoDeExportacion,
} from '@crearticulo/agents';
import {
  armarCatalogoExportable,
  construirPdf,
  construirXlsx,
  hojasDelCatalogo,
  nombreDeArchivo,
  todosLosProductos,
  type CatalogoExportable,
} from '@crearticulo/templates/descargas';
import { dibujarPieza } from '../plantillas/lienzo.ts';
import type { NegocioGuardado, ProductoGuardado, Servicio, Situacion } from '../servicio/tipos.ts';

const LADO_EN_PDF = 720;

const MIME: Record<TipoDeExportacion, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

function guardar(bytes: Uint8Array | Blob, archivo: string, tipo: TipoDeExportacion) {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: MIME[tipo] });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function PieDePublicacion({ titulo, texto }: { titulo: string; texto: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{titulo}</p>
        <button type="button" onClick={() => void copiar()} className="rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-stone-300"
          aria-label={`Copiar el texto de ${titulo}`}>
          {copiado ? 'Copiado' : 'Copiar texto'}
        </button>
      </div>
      <p className="whitespace-pre-line rounded-md bg-stone-50 p-2 text-sm text-stone-700">{texto}</p>
    </div>
  );
}

/**
 * HU10 (interfaz FIA-9): las descargas del catálogo terminado. El PDF, los
 * JPG y la hoja de cálculo se arman aquí, en el navegador, con lo que el dueño
 * ya aprobó; cada descarga queda registrada con la versión de su marca. Los
 * pies de publicación se pueden copiar uno por uno.
 */
export default function Descargas({ servicio, negocio, situacion }: { servicio: Servicio; negocio: NegocioGuardado; situacion: Situacion }) {
  const { ejecucion, catalogo, piezas, pies } = situacion;
  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportable = useMemo<CatalogoExportable | null>(() => {
    if (!aprobada || !puedeExportar(ejecucion)) return null;
    return armarCatalogoExportable({
      negocio,
      marca: aprobada,
      categorias: catalogo.categorias,
      fichas: catalogo.fichas,
      productos: negocio.productos,
      tags: catalogo.tags,
      pies,
    });
  }, [aprobada, ejecucion, negocio, catalogo, pies]);

  if (!ejecucion || !aprobada) return null;
  if (ejecucion.etapa === 'exportacion') {
    return (
      <section aria-label="Descargas" className="rounded-lg bg-white p-4 ring-1 ring-stone-200">
        <h2 className="text-2xl font-semibold">Tus descargas</h2>
        <p role="status" className="text-stone-600">
          {ejecucion.estado === 'fallida'
            ? 'No pudimos escribir los textos para redes. Pide intentarlo de nuevo arriba.'
            : 'Estamos escribiendo los textos para redes de cada producto y de cada página. Cuando terminen, aquí descargas tu catálogo.'}
        </p>
      </section>
    );
  }
  if (!exportable) return null;

  const productoDe = (id: string) => negocio.productos.find((p) => p.id === id);
  const composicionDe = (producto: ProductoGuardado): Composicion =>
    piezas.find((p) => p.producto_id === producto.id)?.composicion
      ?? (producto.foto_url ? composicionOriginal('original') : composicionSinFoto());
  const porConfirmar = datosPorConfirmar(catalogo.fichas).reduce((total, f) => total + f.datos.length, 0);
  const productos = todosLosProductos(exportable);

  async function imagenDe(id: string, lado?: number) {
    const producto = productoDe(id);
    if (!producto) throw new Error('No encontré ese producto');
    return dibujarPieza(producto, composicionDe(producto), aprobada!, negocio.moneda, lado);
  }

  /** Arma el archivo, registra la descarga y recién entonces la guarda. */
  async function descargar(clave: string, tipo: TipoDeExportacion, archivo: string, armar: () => Promise<{ bytes: Uint8Array | Blob; sinFoto: number }>) {
    setOcupado(clave);
    setAviso(null);
    setError(null);
    try {
      const { bytes, sinFoto } = await armar();
      const { marca_version } = await servicio.registrarExportacion(negocio.id, tipo, archivo);
      guardar(bytes, archivo, tipo);
      setAviso(`Descargaste ${archivo}, con la versión ${marca_version} de tu marca.${
        sinFoto > 0 ? ` ${sinFoto === 1 ? 'Una foto no se pudo leer y salió' : `${sinFoto} fotos no se pudieron leer y salieron`} con la inicial del producto.` : ''}`);
    } catch (e) {
      setError(`No se pudo descargar ${archivo}: ${(e as Error).message}`);
    } finally {
      setOcupado(null);
    }
  }

  const pdf = () => descargar('pdf', 'pdf', nombreDeArchivo(negocio.nombre, 'pdf'), async () => {
    const imagenes: Record<string, Uint8Array> = {};
    let sinFoto = 0;
    for (const p of productos) {
      const { blob, sin_foto } = await imagenDe(p.id, LADO_EN_PDF);
      imagenes[p.id] = new Uint8Array(await blob.arrayBuffer());
      if (sin_foto) sinFoto += 1;
    }
    return { bytes: await construirPdf(exportable, { imagenes }), sinFoto };
  });

  const zip = () => descargar('zip', 'zip', nombreDeArchivo(negocio.nombre, 'zip', 'imagenes'), async () => {
    const archivos: Record<string, Uint8Array> = {};
    let sinFoto = 0;
    for (const [i, p] of productos.entries()) {
      const { blob, sin_foto } = await imagenDe(p.id);
      const nombre = `${String(i + 1).padStart(2, '0')}-${nombreDeArchivo(negocio.nombre, 'jpg', p.nombre).replace(/^catalogo-/, '')}`;
      archivos[nombre] = new Uint8Array(await blob.arrayBuffer());
      if (sin_foto) sinFoto += 1;
    }
    archivos['textos-para-redes.txt'] = strToU8([
      `Portada\n${exportable.portada.pie}`,
      ...exportable.secciones.map((s) => `Sección ${s.nombre}\n${s.pie}`),
      ...productos.map((p) => `${p.nombre}\n${p.pie}`),
    ].join('\n\n---\n\n'));
    return { bytes: zipSync(archivos, { level: 0 }), sinFoto };
  });

  const xlsx = () => descargar('xlsx', 'xlsx', nombreDeArchivo(negocio.nombre, 'xlsx'), async () => ({
    bytes: construirXlsx(hojasDelCatalogo(exportable)), sinFoto: 0,
  }));

  const jpg = (id: string, nombre: string) => descargar(`jpg-${id}`, 'jpg', nombreDeArchivo(negocio.nombre, 'jpg', nombre), async () => {
    const { blob, sin_foto } = await imagenDe(id);
    return { bytes: blob, sinFoto: sin_foto ? 1 : 0 };
  });

  const boton = 'rounded-md px-4 py-2 font-semibold disabled:opacity-50';
  return (
    <section aria-label="Descargas" className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-2xl font-semibold">Tu catálogo está listo</h2>
        <p className="text-stone-600">
          {exportable.secciones.length} {exportable.secciones.length === 1 ? 'sección' : 'secciones'} y {productos.length}{' '}
          {productos.length === 1 ? 'producto o servicio' : 'productos y servicios'}, con la versión {aprobada.version} de tu marca.
          Los archivos se arman en tu navegador.
        </p>
      </header>

      {porConfirmar > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Quedan {porConfirmar} {porConfirmar === 1 ? 'dato' : 'datos'} que escribimos por nuestra cuenta y no confirmaste.
          Salen en las descargas tal como están; puedes corregirlos en las fichas, más abajo, y descargar de nuevo.
        </p>
      )}

      <div className="flex flex-wrap gap-2 rounded-lg bg-stone-900 p-4">
        <button type="button" disabled={ocupado !== null} onClick={() => void pdf()} className={`${boton} bg-white text-stone-900`}>
          {ocupado === 'pdf' ? 'Armando el PDF…' : 'Descargar catálogo en PDF'}
        </button>
        <button type="button" disabled={ocupado !== null} onClick={() => void zip()} className={`${boton} text-white ring-1 ring-white/60`}>
          {ocupado === 'zip' ? 'Armando las imágenes…' : 'Descargar imágenes (JPG)'}
        </button>
        <button type="button" disabled={ocupado !== null} onClick={() => void xlsx()} className={`${boton} text-white ring-1 ring-white/60`}>
          {ocupado === 'xlsx' ? 'Armando el Excel…' : 'Descargar lista en Excel'}
        </button>
      </div>
      {aviso && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm ring-1 ring-green-200">{aviso}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="space-y-3 rounded-lg bg-white p-4 ring-1 ring-stone-200">
        <h3 className="text-lg font-semibold">Textos para redes</h3>
        {exportable.origen_de_pies === 'respaldo' && (
          <p className="text-sm text-stone-500">Algunos textos salieron de una plantilla porque no pudimos escribirlos a tiempo. Revísalos antes de publicar.</p>
        )}
        <PieDePublicacion titulo="Portada del catálogo" texto={exportable.portada.pie} />
        {exportable.secciones.map((seccion) => (
          <section key={seccion.id} aria-label={`Textos de ${seccion.nombre}`} className="space-y-3 border-t border-stone-100 pt-3">
            <PieDePublicacion titulo={`Página de ${seccion.nombre}`} texto={seccion.pie} />
            {seccion.productos.map((p) => (
              <article key={p.id} aria-label={`Texto de ${p.nombre}`} className="space-y-1 pl-3">
                <PieDePublicacion titulo={p.nombre} texto={p.pie} />
                <button type="button" disabled={ocupado !== null} onClick={() => void jpg(p.id, p.nombre)}
                  className="rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-stone-300 disabled:opacity-50">
                  {ocupado === `jpg-${p.id}` ? 'Armando…' : 'Descargar su JPG'}
                </button>
              </article>
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}
