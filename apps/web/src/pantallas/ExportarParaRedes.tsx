import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { strToU8, zipSync } from 'fflate';
import type { PropuestaMarca, TipoDeExportacion } from '@crearticulo/agents';
import {
  ESTRUCTURA,
  ESTRUCTURAS,
  FORMATO_DE_PLATAFORMA,
  LARGO_DE_LLAMADA,
  LLAMADAS,
  NOMBRE_DE_PLATAFORMA,
  PLATAFORMAS,
  TEXTO_DE_LLAMADA,
  codigoDeArticulo,
  estructuraInicial,
  estructuraSugerida,
  formatosDe,
  nombreDeArchivo,
  partirEnCarruseles,
  textoDeLlamada,
  textoParaPlataforma,
  textosDePieza,
  textosDelCatalogo,
  tieneEstructuras,
  type CalificacionDePieza,
  type ContextoDeTexto,
  type Estructura,
  type EstructuraDelRubro,
  type FormatoDePlataforma,
  type Llamada,
  type MotivoDeEstructura,
  type Plataforma,
  type ProductoExportable,
  type Puntaje,
} from '@crearticulo/templates/descargas';
import { Aviso, Boton, Girando } from '../componentes/ui.tsx';
import { FichaDeTienda, Historia, NovedadDePerfil, PortadaDePagina, PostDeFeed, PostDePagina, type Perfil } from '../componentes/SimulacionEnRedes.tsx';
import { dibujarFormatoDePlataforma, dibujarPortada, extensionDe } from '../plantillas/plataformas.ts';
import type { Servicio } from '../servicio/tipos.ts';

/**
 * US-CRE-22: las piezas y los textos de cada producto adaptados a Instagram,
 * Facebook, Google Maps y el catálogo de WhatsApp Business, con descarga por
 * formato y de todo junto. El dueño califica qué tan convincente le parece cada
 * pieza para vender, y sus notas (y las de su rubro) eligen la estructura con
 * que salen las próximas.
 */
interface Preferencias {
  llamada: Llamada | 'propia' | null;
  propia: string;
  direccion: string;
}

const SIN_PREFERENCIAS: Preferencias = { llamada: null, propia: '', direccion: '' };
const LARGO_DE_DIRECCION = 80;

function leerPreferencias(negocioId: string): Preferencias {
  try {
    const guardadas = JSON.parse(localStorage.getItem(`crearticulo-redes-${negocioId}`) ?? '{}') as Partial<Preferencias>;
    return {
      llamada: guardadas.llamada === 'propia' || LLAMADAS.includes(guardadas.llamada as Llamada) ? guardadas.llamada! : null,
      propia: typeof guardadas.propia === 'string' ? guardadas.propia.slice(0, LARGO_DE_LLAMADA) : '',
      direccion: typeof guardadas.direccion === 'string' ? guardadas.direccion.slice(0, LARGO_DE_DIRECCION) : '',
    };
  } catch {
    return SIN_PREFERENCIAS;
  }
}

const POR_QUE: Record<MotivoDeEstructura, string> = {
  tuyas: 'Sale primero porque es la que mejor calificaste en este formato.',
  rubro: 'Sale primero porque es la mejor calificada por otros negocios de tu rubro.',
  inicial: 'Sale primero por el estilo de tu marca. Califica tus piezas y las próximas saldrán con la que más te convenza.',
};

const NOTAS: { puntaje: Puntaje; texto: string }[] = [
  { puntaje: 1, texto: 'Nada' },
  { puntaje: 2, texto: 'Poco' },
  { puntaje: 3, texto: 'Algo' },
  { puntaje: 4, texto: 'Bastante' },
  { puntaje: 5, texto: 'Mucho' },
];

export interface ImagenLimpia {
  blob: Blob;
  sin_foto: boolean;
}

function Campo({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <div className="flex items-start gap-2 rounded-xl bg-stone-50 p-2.5 ring-1 ring-stone-200">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{etiqueta}</p>
        <p className="whitespace-pre-line break-words text-sm text-stone-900">{valor}</p>
      </div>
      <button type="button" onClick={() => void copiar()} aria-label={`Copiar ${etiqueta}`} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-white">
        {copiado ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  );
}

export function ExportarParaRedes({ servicio, negocioId, negocio, marca, estilo, logoUrl, productos, imagenLimpia, ocupado, descargar, Pie, direccionDelNegocio }: {
  servicio: Servicio;
  negocioId: string;
  negocio: ContextoDeTexto['negocio'] & { frase: string };
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  /** El estilo de presentación de la marca: da la estructura con que se empieza. */
  estilo: string | null | undefined;
  logoUrl: string | null | undefined;
  productos: ProductoExportable[];
  /** La imagen cuadrada del producto, sin nombre ni precio. */
  imagenLimpia: (id: string) => Promise<ImagenLimpia>;
  ocupado: string | null;
  descargar: (clave: string, tipo: TipoDeExportacion, archivo: string, armar: () => Promise<{ bytes: Uint8Array | Blob; sinFoto: number }>) => Promise<void>;
  Pie: ComponentType<{ titulo: string; texto: string }>;
  /** La dirección guardada con los contactos del negocio: se usa si aquí no se escribe otra. */
  direccionDelNegocio?: string | null;
}) {
  const [plataforma, setPlataforma] = useState<Plataforma>('instagram');
  const [formato, setFormato] = useState<FormatoDePlataforma>('ig-post');
  const [productoId, setProductoId] = useState(productos[0]?.id ?? '');
  const [elegida, setElegida] = useState<Estructura | null>(null);
  const [preferencias, setPreferencias] = useState<Preferencias>(() => leerPreferencias(negocioId));
  const [calificaciones, setCalificaciones] = useState<CalificacionDePieza[]>([]);
  const [delRubro, setDelRubro] = useState<EstructuraDelRubro[]>([]);
  const [gracias, setGracias] = useState<string | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** La pieza se ve primero como quedaría publicada en su plataforma; el dueño puede pasar a la imagen sola. */
  const [enLaApp, setEnLaApp] = useState(true);

  useEffect(() => {
    let vigente = true;
    void servicio.calificaciones(negocioId).then((c) => vigente && setCalificaciones(c)).catch(() => undefined);
    void servicio.estructurasDelRubro(negocioId).then((r) => vigente && setDelRubro(r)).catch(() => undefined);
    return () => { vigente = false; };
  }, [servicio, negocioId]);

  useEffect(() => {
    localStorage.setItem(`crearticulo-redes-${negocioId}`, JSON.stringify(preferencias));
  }, [negocioId, preferencias]);

  const producto = productos.find((p) => p.id === productoId) ?? productos[0];
  const indice = producto ? productos.indexOf(producto) : 0;
  const datos = FORMATO_DE_PLATAFORMA[formato];
  const conEstructuras = tieneEstructuras(formato);
  const inicial = estructuraInicial(estilo);
  const sugerencia = useMemo(
    () => estructuraSugerida(formato, calificaciones, delRubro, inicial),
    [formato, calificaciones, delRubro, inicial],
  );
  const estructura = elegida ?? sugerencia.estructura;
  const estructuraDe = (f: FormatoDePlataforma) => (f === formato ? estructura : estructuraSugerida(f, calificaciones, delRubro, inicial).estructura);
  const llamadaDe = (p: ProductoExportable) =>
    textoDeLlamada(preferencias.llamada === 'propia' ? null : preferencias.llamada, preferencias.llamada === 'propia' ? preferencias.propia : null, p.tipo, negocio.contacto);
  const direccion = preferencias.direccion.trim() || direccionDelNegocio?.trim() || null;
  const contexto = (p: ProductoExportable, i: number): ContextoDeTexto => ({ negocio, codigo: codigoDeArticulo(i), llamada: llamadaDe(p), direccion });
  const productoDeLaNota = datos.ambito === 'catalogo' ? null : producto?.id ?? null;
  const nota = calificaciones.find((c) => c.producto_id === productoDeLaNota && c.formato === formato && c.estructura === estructura)?.puntaje ?? null;

  async function dibujar(p: ProductoExportable, f: FormatoDePlataforma, imagen?: ImagenLimpia): Promise<{ blob: Blob; sin_foto: boolean }> {
    const limpia = imagen ?? (await imagenLimpia(p.id));
    const blob = await dibujarFormatoDePlataforma(f, {
      imagen: limpia.blob,
      marca,
      negocio: { nombre: negocio.nombre, frase: negocio.frase },
      logoUrl,
      contacto: negocio.contacto,
      direccion,
      textos: textosDePieza(p, llamadaDe(p)),
      estructura: estructuraDe(f),
    });
    return { blob, sin_foto: limpia.sin_foto };
  }

  async function portada(imagenes?: ImagenLimpia[]): Promise<Blob> {
    const limpias = imagenes ?? (await Promise.all(productos.slice(0, 3).map((p) => imagenLimpia(p.id))));
    return dibujarPortada({ imagenes: limpias.map((i) => i.blob), marca, negocio: { nombre: negocio.nombre, frase: negocio.frase }, logoUrl, contacto: negocio.contacto, direccion });
  }

  const claveDeVista = [formato, producto?.id, estructura, producto ? llamadaDe(producto) : '', direccion, logoUrl, negocio.contacto.map((l) => l.texto).join('|')].join('·');
  useEffect(() => {
    if (!producto) return;
    let vigente = true;
    let url: string | null = null;
    setVista(null);
    setError(null);
    (datos.dibujo === 'portada' ? portada() : dibujar(producto, formato).then((r) => r.blob))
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
    // dibujar e imagenLimpia cambian en cada render del padre; la vista depende de lo que entra en claveDeVista.
  }, [claveDeVista]);

  if (!producto) return null;

  function cambiarPlataforma(p: Plataforma) {
    setPlataforma(p);
    setFormato(formatosDe(p)[0]!);
    setElegida(null);
    setGracias(null);
  }

  async function calificar(puntaje: Puntaje) {
    const calificacion: CalificacionDePieza = { producto_id: productoDeLaNota, formato, estructura, puntaje };
    const misma = (c: CalificacionDePieza) => c.producto_id === productoDeLaNota && c.formato === formato && c.estructura === estructura;
    const antes = calificaciones;
    setCalificaciones([...calificaciones.filter((c) => !misma(c)), calificacion]);
    try {
      await servicio.calificarPieza(negocioId, calificacion);
      setGracias(puntaje >= 4
        ? `Anotado. Tus próximas piezas de ${datos.nombre.toLowerCase()} saldrán con la estructura ${ESTRUCTURA[estructura].nombre}.`
        : 'Anotado. Prueba otra estructura y califícala: las próximas saldrán con la que más te convenza.');
    } catch (e) {
      setCalificaciones(antes);
      setGracias(null);
      setError((e as Error).message);
    }
  }

  const extension = extensionDe(formato);
  const clave = `red-${formato}-${producto.id}`;
  const descargarEsta = () => {
    // "pie-de-manzana-wa-catalogo": corto, y dice de qué formato es.
    const detalle = datos.dibujo === 'portada' ? formato : `${producto.nombre} ${formato}`;
    return descargar(clave, 'jpg', nombreDeArchivo(negocio.nombre, extension, detalle), async () => {
      if (datos.dibujo === 'portada') return { bytes: await portada(), sinFoto: 0 };
      const { blob, sin_foto } = await dibujar(producto, formato);
      return { bytes: blob, sinFoto: sin_foto ? 1 : 0 };
    });
  };

  /** Todo lo de la plataforma: cada formato con cada producto, el carrusel por partes, la portada y los textos. */
  const descargarTodo = () => descargar(`red-todo-${plataforma}`, 'zip', nombreDeArchivo(negocio.nombre, 'zip', NOMBRE_DE_PLATAFORMA[plataforma]), async () => {
    const archivos: Record<string, Uint8Array> = {};
    const limpias = new Map<string, ImagenLimpia>();
    const limpiaDe = async (id: string) => {
      if (!limpias.has(id)) limpias.set(id, await imagenLimpia(id));
      return limpias.get(id)!;
    };
    const nombreDe = (p: ProductoExportable, i: number) => `${String(i + 1).padStart(2, '0')}-${nombreDeArchivo('', 'jpg', p.nombre).replace(/^catalogo-negocio-/, '')}`;
    for (const f of formatosDe(plataforma)) {
      const d = FORMATO_DE_PLATAFORMA[f];
      if (d.dibujo === 'portada') {
        const imagenes = await Promise.all(productos.slice(0, 3).map((p) => limpiaDe(p.id)));
        archivos[`${d.carpeta}/portada.png`] = new Uint8Array(await (await portada(imagenes)).arrayBuffer());
        continue;
      }
      const grupos = d.ambito === 'catalogo' ? partirEnCarruseles(productos) : [productos];
      for (const [g, grupo] of grupos.entries()) {
        const carpeta = grupos.length > 1 || d.ambito === 'catalogo' ? `${d.carpeta}/${g + 1}` : d.carpeta;
        for (const p of grupo) {
          const i = productos.indexOf(p);
          const { blob } = await dibujar(p, f, await limpiaDe(p.id));
          archivos[`${carpeta}/${nombreDe(p, d.ambito === 'catalogo' ? grupo.indexOf(p) : i)}`] = new Uint8Array(await blob.arrayBuffer());
        }
      }
    }
    archivos[`textos-${nombreDeArchivo('', 'txt', NOMBRE_DE_PLATAFORMA[plataforma]).replace(/^catalogo-negocio-/, '')}`] =
      strToU8(textosDelCatalogo(plataforma, productos, contexto));
    const sinFoto = [...limpias.values()].filter((l) => l.sin_foto).length;
    return { bytes: zipSync(archivos, { level: 0 }), sinFoto };
  });

  const textos = textoParaPlataforma(plataforma, producto, contexto(producto, indice));
  const ocupadoAqui = ocupado === clave || ocupado === `red-todo-${plataforma}`;
  const altDeLaVista = `${datos.nombre} para ${NOMBRE_DE_PLATAFORMA[plataforma]}${datos.dibujo === 'portada' ? '' : ` de ${producto.nombre}`}`;
  const instagram = negocio.contacto.find((l) => l.red === 'instagram')?.texto.trim().replace(/^@/, '');
  const perfil: Perfil = {
    usuario: plataforma === 'instagram' && instagram ? instagram : negocio.nombre,
    logoUrl,
    color: marca.paleta.find((c) => c.rol === 'primario')?.hex ?? marca.paleta[0]?.hex ?? '#1C1917',
  };
  const grupo = datos.ambito === 'catalogo' ? partirEnCarruseles(productos).find((g) => g.includes(producto)) ?? null : null;
  const lamina = grupo ? { actual: grupo.indexOf(producto) + 1, total: grupo.length } : null;
  const campo = (...etiquetas: string[]) => textos.campos.find((c) => etiquetas.includes(c.etiqueta))?.valor ?? null;
  const simulacion = (imagen: string) => {
    const alt = altDeLaVista;
    switch (formato) {
      case 'ig-historia':
      case 'fb-historia':
        return <Historia perfil={perfil} imagen={imagen} alt={alt} />;
      case 'fb-post':
        return <PostDePagina perfil={perfil} imagen={imagen} alt={alt} ancho={datos.ancho} alto={datos.alto} texto={textos.publicacion} />;
      case 'fb-portada':
        return <PortadaDePagina perfil={perfil} imagen={imagen} alt={alt} frase={negocio.frase} />;
      case 'fb-tienda':
        return <FichaDeTienda perfil={perfil} imagen={imagen} alt={alt} nombre={campo('Título') ?? producto.nombre} precio={campo('Precio')} descripcion={campo('Descripción')} boton="Enviar mensaje" />;
      case 'maps-producto':
        return <FichaDeTienda perfil={perfil} imagen={imagen} alt={alt} nombre={campo('Nombre del producto') ?? producto.nombre} precio={campo('Precio')} descripcion={campo('Descripción')} detalle={campo('Categoría')} boton="Llamar" />;
      case 'maps-publicacion':
        return <NovedadDePerfil perfil={perfil} imagen={imagen} alt={alt} ancho={datos.ancho} alto={datos.alto} texto={textos.publicacion} boton={campo('Botón de la publicación')} />;
      case 'wa-catalogo':
        return <FichaDeTienda perfil={perfil} imagen={imagen} alt={alt} nombre={campo('Nombre') ?? producto.nombre} precio={campo('Precio')} descripcion={campo('Descripción')} detalle={campo('Código') && `Código ${campo('Código')}`} boton="Enviar mensaje al negocio" />;
      default:
        return (
          <PostDeFeed perfil={perfil} ancho={datos.ancho} alto={datos.alto} texto={textos.publicacion} lamina={lamina}
            medio={<img src={imagen} alt={alt} className="h-full w-full object-cover" />} />
        );
    }
  };
  const anchoMaximo = datos.alto > datos.ancho * 1.5 ? 300 : datos.ancho > datos.alto * 1.5 ? 620 : 460;

  return (
    <section aria-label="Exporta para tus redes" className="space-y-4 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Exporta para tus redes</h3>
        <p className="text-sm text-stone-600">
          Cada plataforma con su medida y sus textos: Instagram, Facebook, Google Maps y el catálogo de WhatsApp Business.
          Califica qué tan convincente es cada pieza para vender y las próximas saldrán como más te gusta.
        </p>
      </div>

      <div role="tablist" aria-label="Plataforma" className="flex flex-wrap gap-2">
        {PLATAFORMAS.map((p) => (
          <button key={p} type="button" role="tab" aria-selected={p === plataforma} onClick={() => cambiarPlataforma(p)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${p === plataforma ? 'bg-stone-900 text-white ring-stone-900' : 'bg-stone-50 text-stone-800 ring-stone-200 hover:bg-stone-100'}`}>
            {NOMBRE_DE_PLATAFORMA[p]}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Formato</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {formatosDe(plataforma).map((f) => (
                <label key={f} className={`cursor-pointer rounded-xl p-3 text-sm ring-1 ${f === formato ? 'bg-stone-900 text-white ring-stone-900' : 'bg-stone-50 ring-stone-200 hover:bg-stone-100'}`}>
                  <input type="radio" name="formato-de-plataforma" value={f} checked={f === formato} onChange={() => { setFormato(f); setElegida(null); setGracias(null); }} className="sr-only" />
                  <span className="block font-semibold">{FORMATO_DE_PLATAFORMA[f].nombre}</span>
                  <span className={`block text-xs ${f === formato ? 'text-stone-300' : 'text-stone-500'}`}>{FORMATO_DE_PLATAFORMA[f].detalle}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {datos.dibujo !== 'portada' && (
            <label className="etiqueta">{datos.ambito === 'catalogo' ? 'Vista previa de la lámina de' : 'Producto o servicio'}
              <select className="campo" value={producto.id} onChange={(e) => { setProductoId(e.target.value); setGracias(null); }}>
                {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </label>
          )}

          {conEstructuras && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Estructura</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {ESTRUCTURAS.map((e) => (
                  <label key={e} className={`cursor-pointer rounded-xl p-3 text-sm ring-1 ${e === estructura ? 'bg-stone-900 text-white ring-stone-900' : 'bg-stone-50 ring-stone-200 hover:bg-stone-100'}`}>
                    <input type="radio" name="estructura-de-pieza" value={e} checked={e === estructura} onChange={() => { setElegida(e); setGracias(null); }} className="sr-only" />
                    <span className="block font-semibold">{ESTRUCTURA[e].nombre}{e === sugerencia.estructura ? ' ★' : ''}</span>
                    <span className={`block text-xs ${e === estructura ? 'text-stone-300' : 'text-stone-500'}`}>{ESTRUCTURA[e].detalle}</span>
                  </label>
                ))}
              </div>
              <p className="text-xs text-stone-500">★ {ESTRUCTURA[sugerencia.estructura].nombre}: {POR_QUE[sugerencia.motivo]}</p>
            </fieldset>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="etiqueta">Llamada a la acción
              <select className="campo" value={preferencias.llamada ?? ''} onChange={(e) => setPreferencias({ ...preferencias, llamada: (e.target.value || null) as Preferencias['llamada'] })}>
                <option value="">Según el producto ({textoDeLlamada(null, null, producto.tipo, negocio.contacto)})</option>
                {LLAMADAS.map((l) => <option key={l} value={l}>{TEXTO_DE_LLAMADA[l]}</option>)}
                <option value="propia">Escribir la mía</option>
              </select>
            </label>
            {preferencias.llamada === 'propia' && (
              <label className="etiqueta">Tu llamada
                <input className="campo" maxLength={LARGO_DE_LLAMADA} value={preferencias.propia} placeholder="Ej.: Pide tu visita técnica gratis"
                  onChange={(e) => setPreferencias({ ...preferencias, propia: e.target.value })} />
              </label>
            )}
            <label className="etiqueta sm:col-span-2">Dirección del local (opcional)
              <input className="campo" maxLength={LARGO_DE_DIRECCION} value={preferencias.direccion} placeholder={direccionDelNegocio?.trim() || 'Ej.: Av. Grau 123, Galería Central, tienda 45'}
                onChange={(e) => setPreferencias({ ...preferencias, direccion: e.target.value })} />
            </label>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Boton cargando={ocupado === clave} disabled={ocupado !== null || !vista} onClick={() => void descargarEsta()} className="w-full sm:w-auto">
              {ocupado === clave ? 'Armando…' : `Descargar esta pieza (${extension.toUpperCase()})`}
            </Boton>
            <Boton variante="secundario" cargando={ocupado === `red-todo-${plataforma}`} disabled={ocupado !== null} onClick={() => void descargarTodo()} className="w-full sm:w-auto">
              {ocupado === `red-todo-${plataforma}` ? 'Armando todo…' : `Descargar todo para ${NOMBRE_DE_PLATAFORMA[plataforma]} (.zip)`}
            </Boton>
          </div>
          {ocupadoAqui && <p className="text-xs text-stone-500">Se arma en tu navegador. Con muchos productos puede tardar un poco.</p>}
        </div>

        <div className="space-y-3">
          <div role="radiogroup" aria-label="Cómo ver la pieza" className="inline-flex flex-wrap rounded-full bg-stone-100 p-1 text-sm font-semibold">
            {([[true, `Como se ve en ${NOMBRE_DE_PLATAFORMA[plataforma]}`], [false, 'Solo la imagen']] as const).map(([valor, texto]) => (
              <button key={texto} type="button" role="radio" aria-checked={enLaApp === valor} onClick={() => setEnLaApp(valor)}
                className={`min-h-10 rounded-full px-3.5 py-1.5 transition-colors ${enLaApp === valor ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}>
                {texto}
              </button>
            ))}
          </div>
          {enLaApp && vista ? (
            <figure key="en-la-app" className="flex animate-desvanecer items-start justify-center rounded-2xl bg-stone-100 p-3 sm:p-5">
              {simulacion(vista)}
            </figure>
          ) : (
            <figure key="sola" className="flex animate-desvanecer items-start justify-center rounded-2xl bg-stone-100 p-3">
              <div className="w-full" style={{ maxWidth: anchoMaximo, aspectRatio: `${datos.ancho} / ${datos.alto}` }}>
                {vista ? (
                  <img src={vista} alt={altDeLaVista} className="h-full w-full rounded-lg object-contain shadow-sm" />
                ) : error ? (
                  <Aviso tono="error" role="alert">{error}</Aviso>
                ) : (
                  <p className="flex h-full items-center justify-center gap-2 text-sm text-stone-500"><Girando /> Armando la vista previa…</p>
                )}
              </div>
            </figure>
          )}
          {datos.dibujo !== 'portada' && (
            <div className="space-y-2 border-t border-stone-100 pt-4">
              <h4 className="font-semibold">Textos para {NOMBRE_DE_PLATAFORMA[plataforma]}</h4>
              <p className="text-sm text-stone-600">
                {plataforma === 'whatsapp' ? 'Los campos del artículo en tu catálogo de WhatsApp Business.'
                  : plataforma === 'maps' ? 'Los campos del producto en tu perfil de Google y el texto para la publicación.'
                    : plataforma === 'facebook' ? 'Los campos de la tienda y el texto para publicar.'
                      : 'El texto para publicar, ya con los hashtags.'}
              </p>
              {textos.campos.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {textos.campos.map((c) => <Campo key={c.etiqueta} etiqueta={c.etiqueta} valor={c.valor} />)}
                </div>
              )}
              {textos.publicacion && <Pie titulo={`Texto para publicar en ${NOMBRE_DE_PLATAFORMA[plataforma]}`} texto={textos.publicacion} />}
            </div>
          )}

          {conEstructuras && (
            <fieldset className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
              <legend className="sr-only">Calificación</legend>
              <p className="text-sm font-semibold">¿Qué tan convincente te parece para vender?</p>
              <div className="flex flex-wrap gap-1.5">
                {NOTAS.map((n) => (
                  <button key={n.puntaje} type="button" aria-pressed={nota === n.puntaje} onClick={() => void calificar(n.puntaje)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ${nota === n.puntaje ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-800 ring-stone-300 hover:bg-stone-100'}`}>
                    {n.puntaje} · {n.texto}
                  </button>
                ))}
              </div>
              {gracias && <p role="status" className="text-xs text-stone-600">{gracias}</p>}
            </fieldset>
          )}
        </div>
      </div>
    </section>
  );
}
