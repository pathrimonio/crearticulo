import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AltaNegocio as EsquemaAlta, DESCRIPCION_MAXIMA, describirErroresDelAlta, validarFoto } from '@crearticulo/agents';
import {
  borradorAAlta,
  borrarBorrador,
  filaConDatos,
  filaVacia,
  guardarBorrador,
  leerBorrador,
  type BorradorAlta,
  type TipoDeFila,
} from '../borrador.ts';
import { leerListaDeProductos, nombreDesdeArchivo } from '../listaDeProductos.ts';
import { Aviso, Boton } from '../componentes/ui.tsx';
import type { FotosPorProducto, NegocioGuardado, Servicio } from '../servicio/tipos.ts';
import { coloresDelLogo } from '../plantillas/coloresDelLogo.ts';
import { guardarEntregas, leerEntregas, NEGOCIO_NUEVO, pasarEntregasAlNegocio, revisaCadaPaso, type EleccionDeEntregas } from '../preferencias.ts';
import { QueRecibir } from './QueRecibir.tsx';

const coloresIguales = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c.toUpperCase() === b[i]!.toUpperCase());

/** HU01: el dueño ingresa su negocio, lo que vende (productos o servicios, con foto) y, si tiene, su branding previo. */
export function AltaNegocio({ servicio, alCrear }: { servicio: Servicio; alCrear: (n: NegocioGuardado) => void }) {
  const [borrador, setBorrador] = useState<BorradorAlta>(() => leerBorrador(localStorage));
  const [fotos, setFotos] = useState<FotosPorProducto>({});
  const [logo, setLogo] = useState<File | null>(null);
  const [coloresLogo, setColoresLogo] = useState<string[]>([]);
  const vistaDelLogo = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  useEffect(() => () => { if (vistaDelLogo) URL.revokeObjectURL(vistaDelLogo); }, [vistaDelLogo]);

  /** Al elegir el logo se leen sus colores: si el dueño no puso otros, son los de su primera marca. */
  async function elegirLogo(archivo: File | null) {
    setLogo(archivo);
    const colores = await coloresDelLogo(archivo);
    setColoresLogo(colores);
    if (colores.length > 0) setBorrador((b) => (b.colores.length === 0 ? { ...b, colores } : b));
  }
  // FIA-9: lo que el dueño quiere llevarse; espera en el navegador hasta que el negocio existe.
  const [entregas, setEntregas] = useState<EleccionDeEntregas>(() => leerEntregas(NEGOCIO_NUEVO));
  const cambiarEntregas = (eleccion: EleccionDeEntregas) => {
    setEntregas(eleccion);
    guardarEntregas(NEGOCIO_NUEVO, eleccion);
  };
  const [errores, setErrores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [conBranding, setConBranding] = useState(borrador.colores.length > 0 || borrador.notas_branding !== '');
  // Lo opcional queda plegado; se abre solo si el borrador ya trae algo de ahí.
  const [masDetalles, setMasDetalles] = useState(() => conBranding || [borrador.publico, borrador.instagram, borrador.tiktok, borrador.facebook, borrador.web].some((t) => t.trim() !== '') || borrador.moneda !== 'PEN');
  const refErrores = useRef<HTMLDivElement>(null);

  // Al aparecer errores, se llevan a la vista para que el dueño sepa qué corregir.
  useEffect(() => {
    if (errores.length > 0) refErrores.current?.scrollIntoView({ block: 'center' });
  }, [errores]);

  // Cada cambio queda en el borrador local.
  useEffect(() => guardarBorrador(localStorage, borrador), [borrador]);

  const cambiar = (cambios: Partial<BorradorAlta>) => setBorrador((b) => ({ ...b, ...cambios }));
  const cambiarProducto = (i: number, cambios: Partial<BorradorAlta['productos'][number]>) =>
    setBorrador((b) => ({ ...b, productos: b.productos.map((p, j) => (j === i ? { ...p, ...cambios } : p)) }));

  function elegirFotos(i: number, lista: FileList | null) {
    const archivos = Array.from(lista ?? []);
    const rechazos = archivos.map(validarFoto).filter((m): m is string => m !== null);
    setErrores(rechazos);
    setFotos((f) => ({ ...f, [i]: [...(f[i] ?? []), ...archivos.filter((a) => validarFoto(a) === null)] }));
  }

  /**
   * Varias fotos a la vez: una tarjeta por foto, con el nombre del archivo si dice
   * qué es. Las tarjetas vacías del final se llenan primero.
   */
  function agregarVariasFotos(lista: FileList | null) {
    const archivos = Array.from(lista ?? []);
    const rechazos = archivos.map(validarFoto).filter((m): m is string => m !== null);
    setErrores(rechazos);
    const validas = archivos.filter((a) => validarFoto(a) === null);
    if (validas.length === 0) return;
    const productos = [...borrador.productos];
    const nuevasFotos: FotosPorProducto = { ...fotos };
    // Las tarjetas del final sin texto ni foto se reusan.
    let libre = productos.length;
    while (libre > 0 && !filaConDatos(productos[libre - 1]!) && !(nuevasFotos[libre - 1]?.length)) libre--;
    validas.forEach((archivo, k) => {
      const i = libre + k;
      const fila = productos[i] ?? filaVacia('producto');
      productos[i] = { ...fila, nombre: fila.nombre || nombreDesdeArchivo(archivo.name) };
      nuevasFotos[i] = [archivo];
    });
    setBorrador((b) => ({ ...b, productos }));
    setFotos(nuevasFotos);
    setIrA(libre);
  }

  /** Una lista pegada: un producto por línea, con descripción y precio si los trae. */
  function agregarLista(texto: string): number {
    const leidos = leerListaDeProductos(texto);
    if (leidos.length === 0) return 0;
    const productos = [...borrador.productos];
    let libre = productos.length;
    while (libre > 0 && !filaConDatos(productos[libre - 1]!) && !(fotos[libre - 1]?.length)) libre--;
    leidos.forEach((p, k) => {
      productos[libre + k] = { ...filaVacia('producto'), nombre: p.nombre, descripcion: p.descripcion, precio: p.precio };
    });
    setBorrador((b) => ({ ...b, productos: productos.slice(0, Math.max(libre + leidos.length, 1)) }));
    setIrA(libre);
    return leidos.length;
  }

  // Al agregar productos, el carrusel se mueve a la primera tarjeta nueva.
  const [irA, setIrA] = useState<number | null>(null);
  const refCarrusel = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (irA === null) return;
    const tarjeta = refCarrusel.current?.children[irA] as HTMLElement | undefined;
    tarjeta?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
    tarjeta?.querySelector<HTMLInputElement>('input:not([type=file]):not([type=checkbox])')?.focus({ preventScroll: true });
    setIrA(null);
  }, [irA]);
  const [pegando, setPegando] = useState(false);
  const [lista, setLista] = useState('');

  function quitarProducto(i: number) {
    setBorrador((b) => ({ ...b, productos: b.productos.filter((_, j) => j !== i) }));
    setFotos((f) => {
      const nuevas: FotosPorProducto = {};
      for (const [clave, valor] of Object.entries(f)) {
        const n = Number(clave);
        if (n < i) nuevas[n] = valor;
        if (n > i) nuevas[n - 1] = valor;
      }
      return nuevas;
    });
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    // Una foto sin nombre se perdería al enviar: se pide el nombre antes.
    const sinNombre = borrador.productos.map((p, i) => ({ p, i })).filter(({ p, i }) => (fotos[i]?.length ?? 0) > 0 && p.nombre.trim() === '');
    if (sinNombre.length > 0) {
      setErrores(sinNombre.map(({ i }) => `Ponle nombre al ${borrador.productos[i]!.tipo === 'servicio' ? 'servicio' : 'producto'} ${i + 1}: tiene foto pero no nombre.`));
      return;
    }
    const alta = borradorAAlta(borrador);
    const lectura = EsquemaAlta.safeParse(alta);
    if (!lectura.success) {
      setErrores(describirErroresDelAlta(lectura.error, alta.productos));
      return;
    }
    // Las fotos se indexan por la fila del formulario; al quitar filas vacías se reordenan.
    const filas = borrador.productos
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => filaConDatos(p));
    const fotosOrdenadas: FotosPorProducto = {};
    filas.forEach(({ i }, nuevo) => { if (fotos[i]) fotosOrdenadas[nuevo] = fotos[i]!; });

    setEnviando(true);
    setErrores([]);
    try {
      const negocio = await servicio.crearNegocio(lectura.data, fotosOrdenadas, logo);
      borrarBorrador(localStorage);
      guardarEntregas(NEGOCIO_NUEVO, entregas);
      pasarEntregasAlNegocio(negocio.id);
      alCrear(negocio);
    } catch (e) {
      setErrores([(e as Error).message]);
    } finally {
      setEnviando(false);
    }
  }

  const automatico = !revisaCadaPaso();

  return (
    <form onSubmit={enviar} className="w-full space-y-6 pt-8 sm:pt-12 px-4 sm:px-6 lg:px-10 2xl:px-14" noValidate>
      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-700">Empecemos</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Cuéntanos de tu negocio</h1>
        <p className="max-w-2xl text-stone-600">Con esto tu equipo arma tu marca, tu catálogo y las imágenes para tus redes. Solo lo de arriba es necesario; lo demás puedes agregarlo cuando quieras.</p>
      </header>

      <Seccion numero={1} titulo="Tu negocio" detalle="Lo esencial para que tu marca hable como tú.">
        <label className="etiqueta">Nombre del negocio
          <input className="campo" autoComplete="organization" value={borrador.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="etiqueta">Rubro: ¿qué vendes?
            <input className="campo" value={borrador.rubro} placeholder="Repostería, ropa, celulares…" onChange={(e) => cambiar({ rubro: e.target.value })} />
          </label>
          <label className="etiqueta">WhatsApp <span className="font-normal text-stone-500">(opcional)</span>
            <input className="campo" type="tel" inputMode="tel" autoComplete="tel" value={borrador.whatsapp} placeholder="999 999 999" onChange={(e) => cambiar({ whatsapp: e.target.value })} />
          </label>
        </div>
        <label className="etiqueta">Frase que lo describe
          <input className="campo" value={borrador.frase} placeholder="Postres caseros hechos con fruta de temporada" onChange={(e) => cambiar({ frase: e.target.value })} />
          <span className="mt-1 block text-xs font-normal text-stone-500">Una línea, como se lo dirías a un cliente.</span>
        </label>
      </Seccion>

      <Seccion numero={2} titulo="Lo que vendes" detalle="De cada uno, solo el nombre, una foto y si quieres una descripción. Tu equipo ordena, escribe y estiliza todo el catálogo.">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-semibold text-white focus-within:ring-2 focus-within:ring-orange-400 hover:bg-stone-800">
            <span aria-hidden="true">▦</span> Subir varias fotos a la vez
            <input
              className="sr-only"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
              onChange={(e) => { agregarVariasFotos(e.target.files); e.target.value = ''; }}
            />
          </label>
          <Boton variante="secundario" tamano="sm" aria-expanded={pegando} onClick={() => setPegando((v) => !v)} icono={<span aria-hidden="true">☰</span>}>
            Pegar una lista
          </Boton>
          <span className="text-xs text-stone-500">Una foto es un producto. Si el archivo tiene nombre, lo usamos.</span>
        </div>
        {pegando && (
          <div className="space-y-2 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
            <label className="etiqueta">Tu lista de productos
              <textarea
                className="campo"
                rows={5}
                value={lista}
                onChange={(e) => setLista(e.target.value)}
                placeholder={'Uno por línea, como lo tengas en WhatsApp o Excel:\nPan de masa madre - 800 g, horneado cada mañana - 12\nCiabatta - 8.50'}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Boton
                tamano="sm"
                disabled={lista.trim() === ''}
                onClick={() => {
                  const n = agregarLista(lista);
                  if (n > 0) { setLista(''); setPegando(false); }
                  else setErrores(['No encontramos productos en tu lista. Escribe uno por línea.']);
                }}
              >
                Agregar a mis productos
              </Boton>
              <Boton tamano="sm" variante="fantasma" onClick={() => setPegando(false)}>Cancelar</Boton>
            </div>
            <p className="ayuda">El nombre va primero. Si pones un guion, lo que sigue es la descripción; un número al final es el precio. Las fotos las agregas después en cada tarjeta.</p>
          </div>
        )}
        <ul ref={refCarrusel} aria-label="Tus productos" className="relative -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-3">
          {borrador.productos.map((producto, i) => {
            const clase = producto.tipo === 'servicio' ? 'servicio' : 'producto';
            const Clase = clase === 'servicio' ? 'Servicio' : 'Producto';
            return (
              <li key={i} className="relative w-[17.5rem] shrink-0 snap-start space-y-3 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200 sm:w-[20rem]">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">{i + 1}</span>
                  <label className="etiqueta flex items-center gap-2">
                    <span className="sr-only">Tipo {i + 1}</span>
                    <select
                      className="campo mt-0 w-auto py-1.5 text-sm"
                      value={clase}
                      onChange={(e) => {
                        const tipo = e.target.value as TipoDeFila;
                        // Un servicio no es de marca comercial.
                        cambiarProducto(i, tipo === 'servicio' ? { tipo, es_comercial: false } : { tipo });
                      }}
                    >
                      <option value="producto">Producto</option>
                      <option value="servicio">Servicio</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className="ml-auto inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-stone-500 hover:bg-red-50 hover:text-red-700 disabled:invisible"
                    aria-label={`Quitar ${clase} ${i + 1}`}
                    onClick={() => quitarProducto(i)}
                    disabled={borrador.productos.length === 1}
                  >
                    <span aria-hidden="true">✕</span> <span aria-hidden="true" className="hidden sm:inline">Quitar</span>
                  </button>
                </div>
                <SelectorDeFotos
                  etiqueta={`Fotos del ${clase} ${i + 1}`}
                  archivos={fotos[i] ?? []}
                  alElegir={(lista) => elegirFotos(i, lista)}
                  alQuitar={(j) => setFotos((f) => ({ ...f, [i]: (f[i] ?? []).filter((_, k) => k !== j) }))}
                />
                <label className="etiqueta">{Clase} {i + 1}
                  <input className="campo" value={producto.nombre} placeholder={clase === 'servicio' ? 'Mesa de postres para eventos' : 'Torta de chocolate con fudge'} onChange={(e) => cambiarProducto(i, { nombre: e.target.value })} />
                </label>
                <label className="etiqueta">Descripción del {clase} {i + 1} <span className="font-normal text-stone-500">(opcional)</span>
                  <textarea
                    className="campo"
                    rows={2}
                    maxLength={DESCRIPCION_MAXIMA}
                    value={producto.descripcion}
                    placeholder={clase === 'servicio'
                      ? 'Qué incluye, cuánto dura, dónde se hace…'
                      : 'Qué es, de qué está hecho, tamaño o presentación, para quién es…'}
                    onChange={(e) => cambiarProducto(i, { descripcion: e.target.value })}
                  />
                </label>
                <div className="max-w-[10rem]">
                  <label className="etiqueta">Precio
                    <span className="relative block">
                      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3.5 mt-1.5 flex items-center text-sm text-stone-500">{borrador.moneda === 'USD' ? 'US$' : 'S/'}</span>
                      <input className={`campo ${borrador.moneda === 'USD' ? 'pl-12' : 'pl-9'}`} inputMode="decimal" placeholder="Opcional" value={producto.precio} onChange={(e) => cambiarProducto(i, { precio: e.target.value })} />
                    </span>
                  </label>
                </div>
                {clase === 'producto' && (
                  <div className="space-y-3">
                    <label className="flex items-start gap-3 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4"
                        checked={producto.es_comercial}
                        onChange={(e) => cambiarProducto(i, { es_comercial: e.target.checked })}
                      />
                      <span>
                        Es un producto de marca comercial (lo fabrica otra empresa y se vende en tiendas)
                        <span className="block text-xs text-stone-500">Buscamos sus fotos y datos en la página de la marca. Tú decides qué se usa.</span>
                      </span>
                    </label>
                    {producto.es_comercial && (
                      <div className="grid gap-4 rounded-xl bg-white p-3 ring-1 ring-stone-200 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                        <label className="etiqueta">Marca y modelo
                          <input className="campo" value={producto.marca_modelo} placeholder="Samsung Galaxy A15 128 GB" onChange={(e) => cambiarProducto(i, { marca_modelo: e.target.value })} />
                        </label>
                        <label className="etiqueta">Página del producto en el sitio de la marca <span className="font-normal text-stone-500">(opcional)</span>
                          <input className="campo" type="url" inputMode="url" value={producto.enlace_oficial} placeholder="https://www.marca.com/producto" onChange={(e) => cambiarProducto(i, { enlace_oficial: e.target.value })} />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" tamano="sm" icono={<span aria-hidden="true">＋</span>} onClick={() => cambiar({ productos: [...borrador.productos, filaVacia('producto')] })}>
            Agregar otro producto
          </Boton>
          <Boton variante="secundario" tamano="sm" icono={<span aria-hidden="true">＋</span>} onClick={() => cambiar({ productos: [...borrador.productos, filaVacia('servicio')] })}>
            Agregar un servicio
          </Boton>
        </div>
        <p className="ayuda">Fotos JPG, PNG o HEIC de hasta 10 MB. Si recargas la página, el texto se conserva pero las fotos hay que volver a elegirlas.</p>
      </Seccion>

      <Seccion numero={3} titulo="¿Qué quieres que te entregue tu equipo?" detalle="Marca lo que vas a usar. Puedes cambiarlo después, cuando tu catálogo esté listo.">
        <QueRecibir eleccion={entregas} alCambiar={cambiarEntregas} rubro={borrador.rubro} />
      </Seccion>

      <details className="group rounded-2xl bg-white shadow-sm ring-1 ring-stone-900/10" open={masDetalles} onToggle={(e) => { if (e.target === e.currentTarget) setMasDetalles(e.currentTarget.open); }}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 sm:p-6">
          <span>
            <span className="block text-lg font-semibold leading-tight">Más detalles <span className="font-normal text-stone-500">(opcional)</span></span>
            <span className="block text-sm text-stone-600">Tus redes, tu logo y tus colores si ya los tienes, y la moneda.</span>
          </span>
          <span aria-hidden="true" className="text-xl text-stone-500 transition group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-4 border-t border-stone-100 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="etiqueta">Moneda
              <select className="campo" value={borrador.moneda} onChange={(e) => cambiar({ moneda: e.target.value })}>
                <option value="PEN">Soles (S/)</option>
                <option value="USD">Dólares (US$)</option>
              </select>
            </label>
            <label className="etiqueta">¿A quién le vendes? <span className="font-normal text-stone-500">(opcional)</span>
              <input className="campo" value={borrador.publico} placeholder="Familias de Arequipa que celebran en casa" onChange={(e) => cambiar({ publico: e.target.value })} />
            </label>
            <label className="etiqueta">Instagram <span className="font-normal text-stone-500">(opcional)</span>
              <input className="campo" autoCapitalize="none" autoComplete="off" spellCheck={false} value={borrador.instagram} placeholder="@tunegocio" onChange={(e) => cambiar({ instagram: e.target.value })} />
            </label>
            <label className="etiqueta">TikTok <span className="font-normal text-stone-500">(opcional)</span>
              <input className="campo" autoCapitalize="none" autoComplete="off" spellCheck={false} value={borrador.tiktok} placeholder="@tunegocio" onChange={(e) => cambiar({ tiktok: e.target.value })} />
            </label>
            <label className="etiqueta">Facebook <span className="font-normal text-stone-500">(opcional)</span>
              <input className="campo" autoCapitalize="none" autoComplete="off" spellCheck={false} value={borrador.facebook} placeholder="facebook.com/tunegocio" onChange={(e) => cambiar({ facebook: e.target.value })} />
            </label>
            <label className="etiqueta">Página web <span className="font-normal text-stone-500">(opcional)</span>
              <input className="campo" inputMode="url" autoCapitalize="none" autoComplete="url" spellCheck={false} value={borrador.web} placeholder="tunegocio.pe" onChange={(e) => cambiar({ web: e.target.value })} />
            </label>
          </div>
          <p className="text-sm text-stone-500">Tu WhatsApp y tus redes salen en las imágenes y en el catálogo, para que te escriban.</p>
          <div className="space-y-4 border-t border-stone-100 pt-4">
            <p className="font-semibold">¿Ya tienes logo o colores?</p>
        <label className="flex items-center gap-3 font-medium">
          <input type="checkbox" className="h-5 w-5" checked={conBranding} onChange={(e) => setConBranding(e.target.checked)} />
          Sí, quiero que la marca los respete
        </label>
        {conBranding && (
          <div className="space-y-4 rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200">
            <div className="flex items-center gap-4">
              {vistaDelLogo && (
                <span className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-stone-200">
                  <img src={vistaDelLogo} alt="Tu logo" className="h-full w-full object-cover" />
                </span>
              )}
              <label className="etiqueta min-w-0 flex-1">Logo <span className="font-normal text-stone-500">(opcional)</span>
                <input className="mt-1.5 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" type="file" accept="image/jpeg,image/png" onChange={(e) => void elegirLogo(e.target.files?.[0] ?? null)} />
              </label>
            </div>
            <div>
              <p className="etiqueta">{coloresIguales(borrador.colores, coloresLogo) && coloresLogo.length > 0 ? 'Los colores de tu logo' : 'Tus colores'}</p>
              {coloresLogo.length > 0 && (
                <p className="ayuda mt-0.5">Tu primera marca sale con estos colores. Quita con la ✕ los que no quieras usar.</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {borrador.colores.map((color, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-full bg-white py-1 pl-1 pr-2 ring-1 ring-stone-200">
                    <input type="color" className="h-8 w-8 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={`Color ${i + 1}`} value={color} onChange={(e) => cambiar({ colores: borrador.colores.map((c, j) => (j === i ? e.target.value.toUpperCase() : c)) })} />
                    <span className="font-mono text-xs text-stone-600">{color}</span>
                    <button type="button" className="ml-1 rounded px-1 text-stone-400 hover:text-red-700" aria-label={`Quitar color ${i + 1}`} onClick={() => cambiar({ colores: borrador.colores.filter((_, j) => j !== i) })}>✕</button>
                  </span>
                ))}
                {borrador.colores.length < 6 && (
                  <Boton variante="secundario" tamano="sm" onClick={() => cambiar({ colores: [...borrador.colores, '#8C3B2E'] })}>Agregar color</Boton>
                )}
                {coloresLogo.length > 0 && !coloresIguales(borrador.colores, coloresLogo) && (
                  <Boton variante="secundario" tamano="sm" onClick={() => cambiar({ colores: coloresLogo })}>Usar los colores de mi logo</Boton>
                )}
              </div>
            </div>
            <label className="etiqueta">Tipografías que ya usas <span className="font-normal text-stone-500">(opcional, separadas por coma)</span>
              <input className="campo" value={borrador.tipografias} onChange={(e) => cambiar({ tipografias: e.target.value })} />
            </label>
            <label className="etiqueta">Algo más sobre tu marca <span className="font-normal text-stone-500">(opcional)</span>
              <textarea className="campo" rows={2} value={borrador.notas_branding} onChange={(e) => cambiar({ notas_branding: e.target.value })} />
            </label>
          </div>
        )}
          </div>
        </div>
      </details>


      {errores.length > 0 && (
        <div ref={refErrores} tabIndex={-1} className="outline-none">
          <Aviso tono="error" titulo="Revisa estos datos antes de seguir">
            <ul role="alert" className="list-disc space-y-1 pl-4">
              {errores.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </Aviso>
        </div>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-stone-200 bg-stone-100/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-stone-500">{automatico ? 'Al seguir, tu equipo arma todo solo. Te avisamos cuando esté listo.' : 'Al seguir, tu equipo arma tu marca. Luego la revisas y la apruebas.'}</p>
          <Boton type="submit" tamano="lg" cargando={enviando} className="w-full sm:w-auto">
            {enviando ? 'Guardando…' : 'Crear mi marca'}
          </Boton>
        </div>
      </div>
    </form>
  );
}

/** Una parte numerada del formulario. */
function Seccion({ numero, titulo, detalle, children }: { numero: number; titulo: string; detalle: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-900/10 sm:p-6">
      <legend className="sr-only">{titulo}</legend>
      <div aria-hidden="true" className="flex items-start gap-3">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-sm font-bold text-orange-800">{numero}</span>
        <div>
          <p className="text-lg font-semibold leading-tight">{titulo}</p>
          <p className="text-sm text-stone-600">{detalle}</p>
        </div>
      </div>
      {children}
    </fieldset>
  );
}

/** Elige fotos tocando o arrastrándolas, y las muestra en miniatura para quitar alguna. */
function SelectorDeFotos({ etiqueta, archivos, alElegir, alQuitar }: {
  etiqueta: string;
  archivos: File[];
  alElegir: (lista: FileList | null) => void;
  alQuitar: (indice: number) => void;
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const urls = useMemo(() => archivos.map((a) => URL.createObjectURL(a)), [archivos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="space-y-2">
      {archivos.length > 0 && (
        <img src={urls[0]} alt={`Foto principal: ${archivos[0]!.name}`} className="aspect-[4/3] w-full rounded-xl bg-white object-contain ring-1 ring-stone-200" />
      )}
      <label
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 ${archivos.length > 0 ? 'py-2' : 'py-5'} text-center transition focus-within:border-stone-900 focus-within:ring-2 focus-within:ring-orange-400 ${arrastrando ? 'border-stone-900 bg-white' : 'border-stone-300 bg-white/60 hover:border-stone-400 hover:bg-white'}`}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); alElegir(e.dataTransfer.files); }}
      >
        <span className="text-sm font-semibold text-stone-800">{etiqueta}</span>
        <span className="text-xs text-stone-500">Toca para elegirlas o arrástralas aquí</span>
        <input
          className="sr-only"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
          onChange={(e) => alElegir(e.target.files)}
        />
      </label>
      {archivos.length > 0 && (
        <ul aria-label={`${archivos.length} foto${archivos.length === 1 ? '' : 's'} elegida${archivos.length === 1 ? '' : 's'}`} className="flex flex-wrap gap-2">
          {archivos.map((archivo, j) => (
            <li key={`${archivo.name}-${j}`} className="group relative h-16 w-16 overflow-hidden rounded-lg bg-stone-200 ring-1 ring-stone-300">
              <img src={urls[j]} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => alQuitar(j)}
                aria-label={`Quitar la foto ${archivo.name}`}
                className="absolute right-0.5 top-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-stone-900/80 text-xs text-white"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
