import { useEffect, useId, useRef, useState } from 'react';
import { DESCRIPCION_MAXIMA, problemaDeFotoSubida } from '@crearticulo/agents';
import { leerPrecio } from '../borrador.ts';
import { Boton } from '../componentes/ui.tsx';
import type { CategoriaGuardada, ProductoNuevo } from '../servicio/tipos.ts';

/**
 * El formulario para registrar un producto o servicio nuevo desde el catálogo.
 * Pide lo justo (nombre, precio, sección y foto si hay); el Redactor escribe la
 * ficha y el Diseñador prepara la imagen, como con los demás productos.
 */
export function AgregarProducto({ secciones, nombreDeSeccion, vuelveARevision, alGuardar, alCerrar }: {
  /** Las secciones y subsecciones del catálogo, en orden. */
  secciones: CategoriaGuardada[];
  nombreDeSeccion: (categoria: CategoriaGuardada) => string;
  /** El catálogo ya estaba armado: la imagen nueva se revisa antes de armarlo otra vez. */
  vuelveARevision: boolean;
  alGuardar: (nuevo: ProductoNuevo) => Promise<void>;
  alCerrar: () => void;
}) {
  const id = useId();
  const nombreRef = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<ProductoNuevo['tipo']>('producto');
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [notas, setNotas] = useState('');
  const [seccion, setSeccion] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => nombreRef.current?.focus(), []);
  useEffect(() => {
    if (!foto || typeof URL.createObjectURL !== 'function') {
      setVista(null);
      return;
    }
    const url = URL.createObjectURL(foto);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  function elegirFoto(archivo: File | undefined) {
    if (!archivo) return;
    const problema = problemaDeFotoSubida(archivo);
    setError(problema);
    setFoto(problema ? null : archivo);
  }

  async function guardar() {
    const numero = leerPrecio(precio);
    if (numero !== null && Number.isNaN(numero)) {
      setError('Escribe el precio con números, por ejemplo 45.90, o déjalo vacío para "Precio a consultar".');
      return;
    }
    if (!nombre.trim()) {
      setError(`Escribe el nombre del ${tipo}.`);
      nombreRef.current?.focus();
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await alGuardar({ tipo, nombre: nombre.trim(), precio: numero, notas_dueno: notas.trim() || undefined, categoria_id: seccion || null, foto });
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const campo = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 sm:text-sm';
  return (
    <form aria-labelledby={`${id}-titulo`} className="space-y-4 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-5"
      onSubmit={(e) => { e.preventDefault(); void guardar(); }}
      onKeyDown={(e) => { if (e.key === 'Escape' && !guardando) alCerrar(); }}>
      <div className="space-y-1">
        <h3 id={`${id}-titulo`} className="text-lg font-semibold">Agregar un producto o servicio</h3>
        <p className="text-sm text-stone-600">
          Escribimos su ficha y preparamos su imagen con tu marca, como con los demás.
          {vuelveARevision && ' Tu catálogo vuelve a la revisión de imágenes para que apruebes la nueva, y después se arma otra vez.'}
        </p>
      </div>

      <div role="radiogroup" aria-label="Qué vas a agregar" className="inline-flex rounded-full bg-stone-100 p-1">
        {(['producto', 'servicio'] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
            className={`min-h-11 rounded-full px-4 text-sm font-medium sm:min-h-9 ${tipo === t ? 'bg-white shadow-sm ring-1 ring-black/10' : 'text-stone-600 hover:text-stone-900'}`}>
            {t === 'producto' ? 'Producto' : 'Servicio'}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Nombre</span>
          <input ref={nombreRef} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} required autoComplete="off"
            placeholder={tipo === 'producto' ? 'Por ejemplo: Audífonos inalámbricos' : 'Por ejemplo: Instalación a domicilio'} className={campo} />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Precio</span>
          <input value={precio} onChange={(e) => setPrecio(e.target.value)} inputMode="decimal" placeholder="Vacío: a consultar" className={campo} />
        </label>
      </div>

      {secciones.length > 0 && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Sección</span>
          <select value={seccion} onChange={(e) => setSeccion(e.target.value)} className={campo}>
            <option value="">Sin sección por ahora</option>
            {secciones.map((c) => <option key={c.id} value={c.id}>{nombreDeSeccion(c)}</option>)}
          </select>
        </label>
      )}

      <label className="block space-y-1 text-sm">
        <span className="font-medium">Qué es, cómo es, qué incluye <span className="font-normal text-stone-500">(opcional)</span></span>
        <textarea value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={DESCRIPCION_MAXIMA} rows={2} className={campo}
          placeholder="Lo que escribas aquí lo usamos para su ficha." />
      </label>

      <div className="space-y-1 text-sm">
        <span className="font-medium">Foto <span className="font-normal text-stone-500">(opcional)</span></span>
        <div className="flex flex-wrap items-center gap-3">
          {vista && <img src={vista} alt={`Foto de ${nombre.trim() || `tu ${tipo}`}`} className="h-16 w-16 rounded-lg object-cover ring-1 ring-black/10" />}
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-white px-4 text-sm font-medium ring-1 ring-stone-300 hover:bg-stone-50 focus-within:ring-2 focus-within:ring-stone-900 sm:min-h-9">
            {foto ? 'Cambiar foto' : 'Subir foto'}
            <input type="file" accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif" className="sr-only"
              onChange={(e) => { elegirFoto(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {foto && <Boton tamano="sm" variante="fantasma" onClick={() => setFoto(null)}>Quitar foto</Boton>}
        </div>
        {!foto && <p className="text-xs text-stone-500">Si no tienes una, después puedes buscarla o crearla con IA desde Imágenes.</p>}
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" cargando={guardando}>Agregar al catálogo</Boton>
        <Boton variante="fantasma" onClick={alCerrar} disabled={guardando}>Cancelar</Boton>
      </div>
    </form>
  );
}
