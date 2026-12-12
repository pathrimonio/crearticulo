import { Aviso, BarraDeAvance, Boton, clasesDeBoton } from '../componentes/ui.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  archivoDePublicacion,
  construirXlsx,
  hojaDelPlan,
  hojasDelCatalogo,
  nombreDeArchivo,
  revisarCatalogo,
  todosLosProductos,
  type CatalogoExportable,
  type PublicacionPlaneada,
} from '@crearticulo/templates/descargas';
import type { RedesSociales } from '@crearticulo/agents';
import { dibujarPieza, logoEnPng } from '../plantillas/lienzo.ts';
import { dibujarFormato, FORMATO, type FormatoDePieza } from '../plantillas/formatos.ts';
import type { EtiquetaDeProducto, NegocioGuardado, ProductoGuardado, ProductoNuevo, Servicio, Situacion } from '../servicio/tipos.ts';
import { Entrega } from './Entrega.tsx';
import { WhatsappParaLaEntrega } from '../componentes/WhatsappParaLaEntrega.tsx';
import { ContactosDelNegocio, PiezasDeUnProducto } from './PiezasParaRedes.tsx';
import { ExportarParaRedes } from './ExportarParaRedes.tsx';
import { TextosParaRedes } from './TextosParaRedes.tsx';
import { PlanDeDifusion } from './PlanDeDifusion.tsx';
import { RevisionDelCatalogo } from './Revision.tsx';
import { coloresDeMarca } from '../componentes/MiniaturaDeDiseno.tsx';
import { EVENTO_VER_CATALOGO, VistaDelCatalogo, type PedidoDeVista } from '../componentes/VistaDelCatalogo.tsx';
import { type Entregable } from '../preferencias.ts';
import { useEntregas } from '../useEntregas.ts';

const LADO_EN_PDF = 720;

/** Las imágenes para redes que el dueño puede pedir, en el orden en que van al .zip. */
const IMAGENES: { entregable: Entregable; formato: FormatoDePieza }[] = [
  { entregable: 'posts', formato: 'post' },
  { entregable: 'historias', formato: 'historia' },
  { entregable: 'fichas', formato: 'ficha' },
];
const MIME: Record<TipoDeExportacion, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

function guardar(bytes: Uint8Array | Blob, archivo: string, tipo?: TipoDeExportacion) {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: tipo ? MIME[tipo] : 'application/octet-stream' });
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
        <button type="button" onClick={() => void copiar()} className="min-h-11 rounded-md px-3 py-2 text-sm font-semibold ring-1 ring-stone-300 sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs"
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
/** Íconos propios de cada descarga, con un mismo trazo: hoja con portada, imágenes y tabla. */
function IconoDeFormato({ clave }: { clave: 'pdf' | 'zip' | 'xlsx' }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      {clave === 'pdf' && (
        <>
          <path d="M6 3h8l4 4v14H6z" />
          <path d="M14 3v4h4" />
          <path d="M9 12h6M9 16h4" />
        </>
      )}
      {clave === 'zip' && (
        <>
          <rect x="3" y="5" width="14" height="12" rx="2" />
          <path d="M7 21h12a2 2 0 0 0 2-2V9" />
          <path d="M3 14l4-4 4 4 2-2 4 4" />
        </>
      )}
      {clave === 'xlsx' && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M4 10h16M4 15h16M10 4v16" />
        </>
      )}
    </svg>
  );
}

export default function Descargas({ servicio, negocio, situacion, alGuardarRedes, vista = 'completa', alAgregarProducto, alEditarEtiqueta }: {
  servicio: Servicio;
  negocio: NegocioGuardado;
  situacion: Situacion;
  /** US-CRE-15: guarda el WhatsApp y las redes que salen en las piezas. */
  alGuardarRedes: (redes: RedesSociales) => Promise<void>;
  /** entrega: lo esencial en tres botones y lo de esta semana; completa: todas las descargas. */
  vista?: 'entrega' | 'completa';
  alAgregarProducto?: (nuevo: ProductoNuevo) => Promise<string | void>;
  alEditarEtiqueta?: (productoId: string, etiqueta: EtiquetaDeProducto) => Promise<void>;
}) {
  const { ejecucion, catalogo, piezas, pies } = situacion;
  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entregas, cambiarEntregas] = useEntregas(negocio.id);
  // "Visualizar catálogo": se abre desde su botón o desde la conversación con Catalia.
  const [vistaDelPdf, setVistaDelPdf] = useState<PedidoDeVista | null>(null);
  const sinFotoDelPdf = useRef(0);
  useEffect(() => {
    if (vista !== 'entrega') return;
    const abrir = (e: Event) => setVistaDelPdf((e as CustomEvent<PedidoDeVista>).detail ?? { empezar: 'diseno' });
    window.addEventListener(EVENTO_VER_CATALOGO, abrir);
    return () => window.removeEventListener(EVENTO_VER_CATALOGO, abrir);
  }, [vista]);
  // Se pidió el WhatsApp en la entrega: el aviso de que quedó guardado sigue a la vista.
  const [pidioWhatsapp, setPidioWhatsapp] = useState(false);

  // El aviso de una descarga se va solo, para no tapar la página.
  useEffect(() => {
    if (!aviso) return;
    const reloj = setTimeout(() => setAviso(null), 7000);
    return () => clearTimeout(reloj);
  }, [aviso]);

  const exportable = useMemo<CatalogoExportable | null>(() => {
    if (!aprobada || !puedeExportar(ejecucion)) return null;
    return armarCatalogoExportable({
      negocio: { ...negocio, redes_sociales: negocio.redes },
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
    if (vista === 'entrega') return null;
    return (
      <section aria-label="Descargas" className="space-y-2 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/10 sm:p-6">
        <h2 className="text-2xl font-semibold">Tus descargas</h2>
        {ejecucion.estado !== 'fallida' && <BarraDeAvance valor={null} etiqueta="Preparando tus descargas" className="text-stone-900" />}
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
  // US-CRE-16: lo que el Revisor le pide mirar al dueño antes de compartir.
  const observaciones = revisarCatalogo(exportable, {
    porConfirmar: Object.fromEntries(datosPorConfirmar(catalogo.fichas).map((f) => [f.producto_id, f.datos.length])),
    ilustrativas: negocio.productos.filter((p) => p.foto_ilustrativa).map((p) => p.id),
  });
  const productos = todosLosProductos(exportable);

  async function imagenDe(id: string, lado?: number) {
    const producto = productoDe(id);
    if (!producto) throw new Error('No encontré ese producto');
    const pieza = piezas.find((p) => p.producto_id === producto.id);
    return dibujarPieza(producto, composicionDe(producto), aprobada!, negocio.moneda, lado, pieza?.recorte_url ?? null, pieza?.escena_url ?? null);
  }

  /** US-CRE-22: la imagen del producto sola, sin nombre ni precio, para las piezas por plataforma. */
  async function imagenLimpia(id: string) {
    const producto = productoDe(id);
    if (!producto) throw new Error('No encontré ese producto');
    const pieza = piezas.find((p) => p.producto_id === producto.id);
    return dibujarPieza(producto, composicionDe(producto), aprobada!, negocio.moneda, undefined, pieza?.recorte_url ?? null, pieza?.escena_url ?? null, true);
  }

  /** Una pieza para redes (HU08): la imagen del producto con el logo y los contactos del negocio. */
  async function piezaDe(id: string, formato: FormatoDePieza) {
    const producto = productos.find((p) => p.id === id);
    if (!producto) throw new Error('No encontré ese producto');
    const { blob, sin_foto } = await imagenDe(id);
    const pieza = await dibujarFormato(formato, {
      base: blob,
      marca: aprobada!,
      negocio: { nombre: negocio.nombre, frase: negocio.frase },
      logoUrl: negocio.logo_url,
      contacto: exportable!.negocio.contacto,
      producto,
    });
    return { blob: pieza, sin_foto };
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

  /** El PDF con el diseño elegido; lo usan la descarga directa y "Visualizar catálogo". */
  async function armarPdf() {
    const imagenes: Record<string, Uint8Array> = {};
    let sinFoto = 0;
    for (const p of productos) {
      const { blob, sin_foto } = await imagenDe(p.id, LADO_EN_PDF);
      imagenes[p.id] = new Uint8Array(await blob.arrayBuffer());
      if (sin_foto) sinFoto += 1;
    }
    const porPagina = entregas.paginas === 0 ? null : entregas.paginas;
    return { bytes: await construirPdf(exportable!, { imagenes, logo: await logoEnPng(negocio.logo_url), diseno: entregas.diseno, porPagina }), sinFoto };
  }
  const archivoPdf = nombreDeArchivo(negocio.nombre, 'pdf');
  const pdf = () => descargar('pdf', 'pdf', archivoPdf, armarPdf);

  /** Las imágenes elegidas (post, historia, ficha) de cada producto, con los textos, en un .zip. */
  const formatosElegidos = IMAGENES.filter((i) => entregas.entregables.includes(i.entregable)).map((i) => i.formato);
  const zip = (formatos: FormatoDePieza[] = formatosElegidos.length > 0 ? formatosElegidos : ['post', 'historia']) => descargar('zip', 'zip', nombreDeArchivo(negocio.nombre, 'zip', 'imagenes'), async () => {
    const archivos: Record<string, Uint8Array> = {};
    let sinFoto = 0;
    for (const [i, p] of productos.entries()) {
      const nombre = `${String(i + 1).padStart(2, '0')}-${nombreDeArchivo(negocio.nombre, 'jpg', p.nombre).replace(/^catalogo-/, '')}`;
      let leida = true;
      for (const formato of formatos) {
        // El post cuadrado va suelto, como siempre; las historias y las fichas, en su carpeta.
        const { blob, sin_foto } = await piezaDe(p.id, formato);
        archivos[formato === 'post' ? nombre : `${FORMATO[formato].carpeta}/${nombre}`] = new Uint8Array(await blob.arrayBuffer());
        if (sin_foto) leida = false;
      }
      if (!leida) sinFoto += 1;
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

  const jpg = (id: string, nombre: string, formato: FormatoDePieza = 'post', clave = `jpg-${id}`) => {
    const sufijo = formato === 'post' ? nombre : `${nombre} ${FORMATO[formato].nombre}`;
    return descargar(clave, 'jpg', nombreDeArchivo(negocio.nombre, 'jpg', sufijo), async () => {
      const { blob, sin_foto } = await piezaDe(id, formato);
      return { bytes: blob, sinFoto: sin_foto ? 1 : 0 };
    });
  };

  /** US-CRE-14: las imágenes del plan, numeradas por día, con la hoja y los textos. */
  const imagenesDelPlan = (plan: PublicacionPlaneada[]) => descargar('plan-imagenes', 'zip', nombreDeArchivo(negocio.nombre, 'zip', 'plan de difusion'), async () => {
    const archivos: Record<string, Uint8Array> = {};
    const hechas = new Map<string, Uint8Array>();
    let sinFoto = 0;
    for (const p of plan) {
      const clave = `${p.producto_id}-${p.formato}`;
      if (!hechas.has(clave)) {
        const { blob, sin_foto } = await piezaDe(p.producto_id, p.formato);
        hechas.set(clave, new Uint8Array(await blob.arrayBuffer()));
        if (sin_foto) sinFoto += 1;
      }
      archivos[archivoDePublicacion(p)] = hechas.get(clave)!;
    }
    archivos['plan-de-difusion.xlsx'] = construirXlsx([hojaDelPlan(plan)]);
    archivos['textos-del-plan.txt'] = strToU8(plan.map((p) =>
      `${p.numero}. ${p.dia_semana} ${p.fecha}, ${p.hora} · ${p.titulo}\n${p.texto}\n${p.hashtags.join(' ')}`).join('\n\n---\n\n'));
    return { bytes: zipSync(archivos, { level: 0 }), sinFoto };
  });

  const hojaDelPlanDeDifusion = (plan: PublicacionPlaneada[]) => descargar('plan-hoja', 'xlsx', nombreDeArchivo(negocio.nombre, 'xlsx', 'plan de difusion'), async () => ({
    bytes: construirXlsx([hojaDelPlan(plan)]), sinFoto: 0,
  }));

  function calendario(ics: string) {
    const archivo = nombreDeArchivo(negocio.nombre, 'ics', 'plan de difusion');
    guardar(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), archivo);
    setError(null);
    setAviso(`Descargaste ${archivo}. Ábrelo en tu celular para agregar los recordatorios a tu calendario.`);
  }

  const formatos = [
    { clave: 'pdf', titulo: 'Catálogo en PDF', detalle: 'Portada, secciones y una ficha por producto, listo para enviar por WhatsApp o imprimir.', accion: pdf, texto: 'Descargar catálogo en PDF', armando: 'Armando el PDF…', principal: true },
    { clave: 'zip', titulo: 'Imágenes para redes', detalle: 'Las imágenes que elegiste de cada producto, con tu logo y tus contactos, y los textos para publicar, en un .zip.', accion: () => zip(), texto: 'Descargar imágenes (JPG)', armando: 'Armando las imágenes…', principal: false },
    { clave: 'xlsx', titulo: 'Lista en Excel', detalle: 'Nombre, precio, sección y tags de cada producto, para tu inventario o tienda en línea.', accion: xlsx, texto: 'Descargar lista en Excel', armando: 'Armando el Excel…', principal: false },
  ] as const;
  const avisos = (
    <>
      {/* Las descargas están en varias partes de la página: el aviso flota abajo para que se vea desde cualquiera. */}
      {(aviso || error) && (
        <div className="fixed inset-x-3 bottom-3 z-30 sm:left-auto sm:right-6 sm:w-[28rem]">
          {aviso && (
            <div role="status" className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-950 shadow-lg ring-1 ring-emerald-200 sm:p-4">
              <p className="flex-1">{aviso}</p>
              <button type="button" aria-label="Cerrar aviso" onClick={() => setAviso(null)} className="rounded-md px-1.5 text-lg leading-none text-emerald-900 hover:bg-emerald-100">×</button>
            </div>
          )}
          {error && (
            <div className="relative">
              <Aviso tono="error" role="alert" className="pr-10 shadow-lg">{error}</Aviso>
              <button type="button" aria-label="Cerrar aviso" onClick={() => setError(null)} className="absolute right-2 top-2 rounded-md px-1.5 text-lg leading-none text-red-900 hover:bg-red-100">×</button>
            </div>
          )}
        </div>
      )}

    </>
  );

  if (vista === 'entrega') {
    // Sin WhatsApp, el catálogo no le dice al cliente cómo pedir: se pide antes de las descargas.
    const sinWhatsapp = !exportable.negocio.contacto.some((l) => l.red === 'whatsapp');
    return (
      <div className="space-y-4">
        {(sinWhatsapp || pidioWhatsapp) && (
          <WhatsappParaLaEntrega redes={negocio.redes} alGuardar={async (r) => { setPidioWhatsapp(true); await alGuardarRedes(r); }} />
        )}
        <Entrega
          negocio={negocio}
          exportable={exportable}
          productos={productos}
          categorias={catalogo.categorias}
          ocupado={ocupado}
          Pie={PieDePublicacion}
          entregas={entregas}
          alCambiarEntregas={cambiarEntregas}
          estilo={exportable.marca.presentacion?.estilo ?? 'editorial'}
          alVisualizarPdf={() => setVistaDelPdf({ empezar: 'diseno' })}
          alDescargarImagenes={() => void zip()}
          alDescargarExcel={() => void xlsx()}
          alDescargarPlan={(plan) => void imagenesDelPlan(plan)}
          alDescargarPieza={(p, formato) => void jpg(p.id, p.nombre, formato, `pieza-${p.id}-${formato}`)}
          alDescargarCalendario={calendario}
          armarPieza={async (id, formato) => (await piezaDe(id, formato)).blob}
          alAgregarProducto={alAgregarProducto}
          buscarFotosParaNuevo={(busqueda) => servicio.buscarFotosParaNuevo(negocio.id, busqueda)}
          crearSeccion={(nombre) => servicio.crearSeccion(negocio.id, nombre)}
          alEditarEtiqueta={alEditarEtiqueta}
        />
        <VistaDelCatalogo
          pedido={vistaDelPdf}
          alCerrar={() => setVistaDelPdf(null)}
          eleccion={entregas}
          alCambiar={cambiarEntregas}
          rubro={exportable.negocio.rubro}
          estilo={exportable.marca.presentacion?.estilo ?? 'editorial'}
          colores={coloresDeMarca(exportable)}
          archivo={archivoPdf}
          armar={async () => {
            const { bytes, sinFoto } = await armarPdf();
            sinFotoDelPdf.current = sinFoto;
            return new Blob([bytes as BlobPart], { type: MIME.pdf });
          }}
          alDescargar={(blob) => descargar('pdf', 'pdf', archivoPdf, async () => ({ bytes: blob, sinFoto: sinFotoDelPdf.current }))}
          descargando={ocupado === 'pdf'}
        />
        {avisos}
      </div>
    );
  }

  return (
    <section aria-label="Descargas" className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-2xl font-semibold sm:text-3xl">Todas tus descargas</h2>
        <p className="max-w-3xl text-stone-600">
          {exportable.secciones.length} {exportable.secciones.length === 1 ? 'sección' : 'secciones'} y {productos.length}{' '}
          {productos.length === 1 ? 'producto o servicio' : 'productos y servicios'}, con tu marca.
        </p>
      </header>

      <RevisionDelCatalogo observaciones={observaciones} />

      <ul className="grid gap-3 md:grid-cols-3">
        {formatos.map((f) => (
          <li key={f.clave} className={`flex flex-col gap-3 rounded-2xl p-4 shadow-sm ring-1 sm:p-5 ${f.principal ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-900 ring-black/10'}`}>
            <span aria-hidden="true" className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${f.principal ? 'bg-white/10' : 'bg-stone-100'}`}><IconoDeFormato clave={f.clave} /></span>
            <div className="flex-1 space-y-1">
              <h3 className="font-semibold">{f.titulo}</h3>
              <p className={`text-sm ${f.principal ? 'text-stone-300' : 'text-stone-600'}`}>{f.detalle}</p>
            </div>
            <Boton
              variante={f.principal ? 'claro' : 'principal'}
              cargando={ocupado === f.clave}
              disabled={ocupado !== null}
              onClick={() => void f.accion()}
              className="w-full"
            >
              {ocupado === f.clave ? f.armando : f.texto}
            </Boton>
          </li>
        ))}
      </ul>
      {avisos}

      <ContactosDelNegocio redes={negocio.redes} alGuardar={alGuardarRedes} />

      <PiezasDeUnProducto
        productos={productos}
        contacto={exportable.negocio.contacto}
        armar={async (id, formato) => (await piezaDe(id, formato)).blob}
        ocupado={ocupado}
        alDescargar={(p, formato) => void jpg(p.id, p.nombre, formato, `pieza-${p.id}-${formato}`)}
        Pie={PieDePublicacion}
        logoUrl={negocio.logo_url}
      />

      <ExportarParaRedes
        servicio={servicio}
        negocioId={negocio.id}
        negocio={exportable.negocio}
        marca={aprobada}
        estilo={exportable.marca.presentacion.estilo}
        logoUrl={negocio.logo_url}
        productos={productos}
        imagenLimpia={imagenLimpia}
        ocupado={ocupado}
        descargar={descargar}
        Pie={PieDePublicacion}
        direccionDelNegocio={negocio.redes?.direccion}
      />

      {/* El editor por capas vive en Imágenes: aquí solo se llega a él, para no tener dos editores iguales. */}
      <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h3 className="text-lg font-semibold">Flyers, perfiles y fichas a tu gusto</h3>
          <p className="text-sm text-stone-600">Edítalos capa por capa en Imágenes y descárgalos desde ahí.</p>
        </div>
        <a href="#edicion-por-capas" className={clasesDeBoton('secundario', 'md', 'shrink-0')}>Ir a la edición por capas</a>
      </div>

      <PlanDeDifusion
        catalogo={exportable}
        negocio={negocio.nombre}
        ocupado={ocupado}
        alDescargarHoja={(plan) => void hojaDelPlanDeDifusion(plan)}
        alDescargarImagenes={(plan) => void imagenesDelPlan(plan)}
        alDescargarCalendario={calendario}
      />

      <div className="space-y-3 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-6">
        <div>
          <h3 className="text-lg font-semibold">Textos para redes</h3>
          <p className="text-sm text-stone-600">Copia cada texto junto a su imagen. Están escritos con el tono de tu marca.</p>
        </div>
        {exportable.origen_de_pies === 'respaldo' && (
          <p className="text-sm text-stone-500">Algunos textos salieron de una plantilla porque no pudimos escribirlos a tiempo. Revísalos antes de publicar.</p>
        )}
        <TextosParaRedes
          catalogo={exportable}
          perfil={{
            usuario: exportable.negocio.contacto.find((l) => l.red === 'instagram')?.texto.trim().replace(/^@/, '') || negocio.nombre,
            logoUrl: negocio.logo_url,
            color: aprobada.paleta.find((c) => c.rol === 'primario')?.hex ?? aprobada.paleta[0]?.hex ?? '#1C1917',
          }}
          armar={async (id) => (await piezaDe(id, 'post')).blob}
          ocupado={ocupado}
          alDescargar={(p) => void jpg(p.id, p.nombre)}
          Pie={PieDePublicacion}
        />
      </div>
    </section>
  );
}
