import { useEffect, useState, type FormEvent } from 'react';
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
import type { FotosPorProducto, NegocioGuardado, Servicio } from '../servicio/tipos.ts';

const campo = 'mt-1 block w-full rounded-md border border-stone-300 px-3 py-2 focus:border-stone-500 focus:outline-none';

/** HU01: el dueño ingresa su negocio, lo que vende (productos o servicios, con foto) y, si tiene, su branding previo. */
export function AltaNegocio({ servicio, alCrear }: { servicio: Servicio; alCrear: (n: NegocioGuardado) => void }) {
  const [borrador, setBorrador] = useState<BorradorAlta>(() => leerBorrador(localStorage));
  const [fotos, setFotos] = useState<FotosPorProducto>({});
  const [logo, setLogo] = useState<File | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [conBranding, setConBranding] = useState(borrador.colores.length > 0 || borrador.notas_branding !== '');

  // Cada cambio queda en el borrador local.
  useEffect(() => guardarBorrador(localStorage, borrador), [borrador]);

  const cambiar = (cambios: Partial<BorradorAlta>) => setBorrador((b) => ({ ...b, ...cambios }));
  const cambiarProducto = (i: number, cambios: Partial<BorradorAlta['productos'][number]>) =>
    setBorrador((b) => ({ ...b, productos: b.productos.map((p, j) => (j === i ? { ...p, ...cambios } : p)) }));

  function elegirFotos(i: number, lista: FileList | null) {
    const archivos = Array.from(lista ?? []);
    const rechazos = archivos.map(validarFoto).filter((m): m is string => m !== null);
    setErrores(rechazos);
    setFotos((f) => ({ ...f, [i]: archivos.filter((a) => validarFoto(a) === null) }));
  }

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
      alCrear(negocio);
    } catch (e) {
      setErrores([(e as Error).message]);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="mx-auto max-w-2xl space-y-8 p-6" noValidate>
      <header>
        <h1 className="text-3xl font-bold">Cuéntanos de tu negocio</h1>
        <p className="mt-1 text-stone-600">Con esto armamos tu marca y tu catálogo. Lo que escribes se guarda solo en este navegador mientras tanto.</p>
      </header>

      <fieldset className="space-y-4">
        <legend className="text-lg font-semibold">Tu negocio</legend>
        <label className="block">Nombre del negocio
          <input className={campo} value={borrador.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
        </label>
        <label className="block">Frase que lo describe
          <input className={campo} value={borrador.frase} placeholder="Postres caseros hechos con fruta de temporada" onChange={(e) => cambiar({ frase: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">Rubro
            <input className={campo} value={borrador.rubro} placeholder="Repostería" onChange={(e) => cambiar({ rubro: e.target.value })} />
          </label>
          <label className="block">Moneda
            <select className={campo} value={borrador.moneda} onChange={(e) => cambiar({ moneda: e.target.value })}>
              <option value="PEN">Soles (S/)</option>
              <option value="USD">Dólares (US$)</option>
            </select>
          </label>
        </div>
        <label className="block">¿A quién le vendes? (opcional)
          <input className={campo} value={borrador.publico} onChange={(e) => cambiar({ publico: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">Instagram (opcional)
            <input className={campo} value={borrador.instagram} placeholder="@tunegocio" onChange={(e) => cambiar({ instagram: e.target.value })} />
          </label>
          <label className="block">WhatsApp (opcional)
            <input className={campo} value={borrador.whatsapp} onChange={(e) => cambiar({ whatsapp: e.target.value })} />
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-lg font-semibold">Lo que vendes</legend>
        <p className="text-sm text-stone-600">Pueden ser productos, servicios o ambos. El precio es opcional.</p>
        {borrador.productos.map((producto, i) => {
          const clase = producto.tipo === 'servicio' ? 'servicio' : 'producto';
          const Clase = clase === 'servicio' ? 'Servicio' : 'Producto';
          return (
          <div key={i} className="grid grid-cols-12 items-end gap-3 rounded-md bg-white p-3 ring-1 ring-stone-200">
            <label className="col-span-12 block text-sm sm:col-span-2">Tipo {i + 1}
              <select
                className={campo}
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
            <label className="col-span-12 block text-sm sm:col-span-4">{Clase} {i + 1}
              <input className={campo} value={producto.nombre} onChange={(e) => cambiarProducto(i, { nombre: e.target.value })} />
            </label>
            <label className="col-span-5 block text-sm sm:col-span-2">Precio
              <input className={campo} inputMode="decimal" placeholder="Opcional" value={producto.precio} onChange={(e) => cambiarProducto(i, { precio: e.target.value })} />
            </label>
            <label className="col-span-6 block text-sm sm:col-span-3">Fotos del {clase} {i + 1}
              <input
                className="mt-1 block w-full text-sm"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
                onChange={(e) => elegirFotos(i, e.target.files)}
              />
            </label>
            <button type="button" className="col-span-1 pb-2 text-stone-500 hover:text-red-700" aria-label={`Quitar ${clase} ${i + 1}`} onClick={() => quitarProducto(i)} disabled={borrador.productos.length === 1}>
              ✕
            </button>
            <label className="col-span-12 block text-sm">Descripción del {clase} {i + 1} (opcional)
              <textarea
                className={campo}
                rows={2}
                maxLength={DESCRIPCION_MAXIMA}
                value={producto.descripcion}
                placeholder={clase === 'servicio'
                  ? 'Qué incluye, cuánto dura, dónde se hace…'
                  : 'Qué es, de qué está hecho, tamaño o presentación, para quién es…'}
                onChange={(e) => cambiarProducto(i, { descripcion: e.target.value })}
              />
            </label>
            {clase === 'producto' && (
              <div className="col-span-12 space-y-2">
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={producto.es_comercial}
                    onChange={(e) => cambiarProducto(i, { es_comercial: e.target.checked })}
                  />
                  <span>
                    Es un producto de marca comercial (lo fabrica otra empresa y se vende en tiendas)
                    <span className="block text-xs text-stone-500">Buscamos sus fotos y datos en la página de la marca. Tú decides qué se usa.</span>
                  </span>
                </label>
                {producto.es_comercial && (
                  <div className="grid grid-cols-12 gap-3 rounded-md bg-stone-50 p-3">
                    <label className="col-span-12 block text-sm sm:col-span-5">Marca y modelo
                      <input className={campo} value={producto.marca_modelo} placeholder="Samsung Galaxy A15 128 GB" onChange={(e) => cambiarProducto(i, { marca_modelo: e.target.value })} />
                    </label>
                    <label className="col-span-12 block text-sm sm:col-span-7">Página del producto en el sitio de la marca (opcional)
                      <input className={campo} type="url" inputMode="url" value={producto.enlace_oficial} placeholder="https://www.marca.com/producto" onChange={(e) => cambiarProducto(i, { enlace_oficial: e.target.value })} />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })}
        <div className="flex flex-wrap gap-4">
          <button type="button" className="text-sm font-semibold text-stone-700 underline" onClick={() => cambiar({ productos: [...borrador.productos, filaVacia('producto')] })}>
            Agregar otro producto
          </button>
          <button type="button" className="text-sm font-semibold text-stone-700 underline" onClick={() => cambiar({ productos: [...borrador.productos, filaVacia('servicio')] })}>
            Agregar un servicio
          </button>
        </div>
        <p className="text-xs text-stone-500">Fotos JPG, PNG o HEIC de hasta 10 MB. Si recargas la página, el texto se conserva pero las fotos hay que volver a elegirlas.</p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-lg font-semibold">¿Ya tienes logo o colores?</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={conBranding} onChange={(e) => setConBranding(e.target.checked)} />
          Sí, quiero que la marca los respete
        </label>
        {conBranding && (
          <div className="space-y-3 rounded-md bg-white p-3 ring-1 ring-stone-200">
            <div className="flex flex-wrap items-center gap-2">
              {borrador.colores.map((color, i) => (
                <span key={i} className="flex items-center gap-1">
                  <input type="color" aria-label={`Color ${i + 1}`} value={color} onChange={(e) => cambiar({ colores: borrador.colores.map((c, j) => (j === i ? e.target.value.toUpperCase() : c)) })} />
                  <button type="button" aria-label={`Quitar color ${i + 1}`} onClick={() => cambiar({ colores: borrador.colores.filter((_, j) => j !== i) })}>✕</button>
                </span>
              ))}
              {borrador.colores.length < 6 && (
                <button type="button" className="text-sm underline" onClick={() => cambiar({ colores: [...borrador.colores, '#8C3B2E'] })}>Agregar color</button>
              )}
            </div>
            <label className="block text-sm">Tipografías que ya usas (opcional, separadas por coma)
              <input className={campo} value={borrador.tipografias} onChange={(e) => cambiar({ tipografias: e.target.value })} />
            </label>
            <label className="block text-sm">Algo más sobre tu marca (opcional)
              <textarea className={campo} rows={2} value={borrador.notas_branding} onChange={(e) => cambiar({ notas_branding: e.target.value })} />
            </label>
            <label className="block text-sm">Logo (opcional)
              <input className="mt-1 block text-sm" type="file" accept="image/jpeg,image/png" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
            </label>
          </div>
        )}
      </fieldset>

      {errores.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {errores.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <button type="submit" disabled={enviando} className="w-full rounded-md bg-stone-900 px-4 py-3 font-semibold text-white disabled:opacity-60">
        {enviando ? 'Guardando…' : 'Crear mi marca'}
      </button>
    </form>
  );
}
