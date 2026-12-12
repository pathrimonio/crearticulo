import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { encargoAAlta, validarFoto, type EncargoEntendido } from '@crearticulo/agents';
import { Burbuja, Escribiendo } from '../componentes/Burbujas.tsx';
import { Aviso, Boton, MarcaCrearticulo } from '../componentes/ui.tsx';
import { guardarConversacion, mensaje, type MensajeDeConversacion } from '../conversacion.ts';
import { pasarEntregasAlNegocio } from '../preferencias.ts';
import type { FotosPorProducto, NegocioGuardado, Servicio } from '../servicio/tipos.ts';

const EJEMPLOS = [
  'Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50. Me gustan los colores rosado y dorado.',
  'Mi tienda "Pequeño Sol" vende ropa de bebé: bodys a 25, gorritos tejidos a 15 y mantas a 60. Mi WhatsApp es 987654321.',
  'Barbería Don Lucho en Lima. Ofrezco corte clásico a 25, corte y barba a 40 y perfilado de cejas a 10.',
];

const SALUDO = mensaje('jefe', 'Hola, soy Catalia y coordino a tu equipo de IA. Cuéntame de tu negocio como se lo contarías a un amigo: cómo se llama, qué vendes y a qué precio. Si tienes fotos de tus productos, súbelas también.\n\nCon eso mi equipo arma solo tu marca, tus fichas, las imágenes para tus redes y tu catálogo.');

function precio(p: EncargoEntendido['productos'][number], moneda: string): string {
  if (p.precio === null) return 'sin precio';
  const simbolo = moneda === 'PEN' ? 'S/' : moneda === 'USD' ? 'US$' : moneda;
  return `${simbolo} ${p.precio.toFixed(2).replace(/\.00$/, '')}`;
}

/**
 * La entrada de Crearticulo: una sola instrucción, como en una conversación.
 * El Jefe de equipo la entiende (mirando también las fotos), le pasa el
 * negocio al resto del equipo y la persona ve cómo se arma todo, sin llenar
 * un formulario. Solo pregunta algo si no hay nada que vender.
 */
export function Encargo({ servicio, alCrear, alUsarFormulario }: {
  servicio: Servicio;
  alCrear: (n: NegocioGuardado) => void;
  alUsarFormulario: () => void;
}) {
  const [mensajes, setMensajes] = useState<MensajeDeConversacion[]>([SALUDO]);
  const [texto, setTexto] = useState('');
  const [fotos, setFotos] = useState<File[]>([]);
  const [pensando, setPensando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Si el Jefe tuvo que preguntar, la respuesta se suma a lo que ya contó.
  const [contado, setContado] = useState('');
  const vistas = useMemo(() => fotos.map((f) => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(f) : '')), [fotos]);
  useEffect(() => () => vistas.forEach((v) => v && URL.revokeObjectURL(v)), [vistas]);
  const [fotosEnviadas, setFotosEnviadas] = useState<string[]>([]);
  const final = useRef<HTMLDivElement>(null);
  useEffect(() => {
    final.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [mensajes, pensando]);

  function elegirFotos(lista: FileList | null) {
    const archivos = Array.from(lista ?? []);
    const rechazos = archivos.map(validarFoto).filter((m): m is string => m !== null);
    setError(rechazos[0] ?? null);
    setFotos((antes) => [...antes, ...archivos.filter((a) => validarFoto(a) === null)].slice(0, 50));
  }

  const agregar = (...nuevos: MensajeDeConversacion[]) => setMensajes((antes) => [...antes, ...nuevos]);

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    const dicho = texto.trim();
    if ((dicho.length < 3 && fotos.length === 0) || pensando) return;
    const todo = [contado, dicho].filter(Boolean).join('. ');
    const enviadas = fotos;
    agregar(mensaje('persona', dicho || 'Te mando mis fotos.', { fotos: enviadas.length }));
    setFotosEnviadas((antes) => [...antes, ...vistas]);
    setTexto('');
    setFotos([]);
    setError(null);
    setPensando(enviadas.length > 0 ? 'Leyendo lo que me contaste y mirando tus fotos…' : 'Leyendo lo que me contaste…');
    try {
      const { resultado: encargo, conModelo } = await servicio.entenderEncargo(todo || 'Mi negocio', enviadas);
      // Lo único que el Jefe necesita sí o sí: algo que vender.
      const sinNada = enviadas.length === 0 && encargo.productos.length === 1 && encargo.productos[0]!.nombre.startsWith('Producto destacado');
      if (sinNada && !contado) {
        setContado(todo);
        setPensando(null);
        agregar(mensaje('jefe', `Ya sé que es ${encargo.negocio.nombre}. Solo me falta saber qué vendes: dime tus productos o servicios con su precio, o sube fotos de ellos.`));
        return;
      }
      const { alta, fotoDe } = encargoAAlta(encargo);
      const porProducto: FotosPorProducto = {};
      fotoDe.forEach((f, i) => { if (f !== null && enviadas[f]) porProducto[i] = [enviadas[f]!]; });
      const entendido = mensaje('jefe', encargo.resumen, {
        tarjeta: {
          tipo: 'entendido',
          titulo: `${encargo.negocio.nombre} · ${encargo.negocio.rubro}`,
          filas: [
            ...encargo.productos.slice(0, 8).map((p) => `${p.nombre}: ${precio(p, encargo.negocio.moneda)}${p.foto !== null && p.foto !== undefined ? ' · con foto' : ''}`),
            ...(encargo.productos.length > 8 ? [`y ${encargo.productos.length - 8} más`] : []),
            ...(encargo.negocio.colores.length > 0 ? ['Colores que pediste: los usa el Estratega'] : []),
            ...(conModelo ? [] : ['(Entendido con mis reglas, sin el modelo)']),
          ],
        },
      });
      agregar(entendido);
      setPensando('Le paso tu negocio al Estratega de marca…');
      const negocio = await servicio.crearNegocio(alta, porProducto, null);
      pasarEntregasAlNegocio(negocio.id);
      const pase = mensaje('jefe', 'Listo, tu equipo ya empezó. Te cuento aquí lo que cada uno decide y le pasa al siguiente. Si quieres cambiar algo, escríbemelo en cualquier momento.');
      guardarConversacion(negocio.id, [mensaje('persona', todo, { fotos: enviadas.length }), entendido, pase]);
      setPensando(null);
      alCrear(negocio);
    } catch (e) {
      setPensando(null);
      setError((e as Error).message || 'No pudimos empezar. Intenta de nuevo.');
      setTexto(dicho);
      setFotos(enviadas);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col px-3 pt-6 sm:px-6 sm:pt-10">
      <header className="mb-4 space-y-2 px-1">
        <MarcaCrearticulo />
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tu negocio armado con una sola frase</h1>
        <p className="text-stone-600">Escribe qué vendes y tu equipo de IA hace todo el trabajo: marca, fichas, imágenes, catálogo y plan para tus redes.</p>
      </header>

      <ul aria-live="polite" className="flex-1 space-y-3 pb-4">
        {mensajes.map((m) => (
          <Burbuja
            key={m.id}
            m={m}
            fotos={m.de === 'persona' && m.fotos ? (
              <span className="mt-2 flex flex-wrap justify-end gap-1">
                {fotosEnviadas.slice(0, 12).map((v, i) => v && <img key={i} src={v} alt="" className="h-12 w-12 rounded-lg object-cover ring-1 ring-white/30" />)}
              </span>
            ) : undefined}
          />
        ))}
        {pensando && <Escribiendo texto={pensando} />}
        {mensajes.length === 1 && !pensando && (
          <li className="space-y-2 pl-10">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Prueba con un ejemplo</p>
            {EJEMPLOS.map((ejemplo) => (
              <button
                key={ejemplo}
                type="button"
                onClick={() => setTexto(ejemplo)}
                className="block w-full rounded-xl bg-white px-3 py-2 text-left text-sm text-stone-700 shadow-sm ring-1 ring-black/10 transition hover:ring-stone-400"
              >
                {ejemplo}
              </button>
            ))}
          </li>
        )}
      </ul>
      <div ref={final} />

      {error && <Aviso tono="error" role="alert" className="mb-2">{error}</Aviso>}

      <form onSubmit={enviar} className="sticky bottom-0 -mx-3 border-t border-stone-200 bg-stone-50/95 px-3 pb-4 pt-3 backdrop-blur sm:-mx-6 sm:px-6">
        {fotos.length > 0 && (
          <ul aria-label="Fotos para enviar" className="mb-2 flex flex-wrap gap-2">
            {fotos.map((f, i) => (
              <li key={`${f.name}-${i}`} className="relative">
                {vistas[i] ? <img src={vistas[i]} alt={f.name} className="h-14 w-14 rounded-lg object-cover ring-1 ring-black/10" /> : <span className="block h-14 w-14 rounded-lg bg-stone-200" />}
                <button
                  type="button"
                  aria-label={`Quitar ${f.name}`}
                  onClick={() => setFotos((antes) => antes.filter((_, j) => j !== i))}
                  className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-stone-900 text-xs leading-5 text-white"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <label className="inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold text-stone-800 ring-1 ring-black/15 transition hover:ring-stone-400">
            <span aria-hidden="true">📷</span>
            <span className="hidden sm:inline">Fotos</span>
            <span className="sr-only sm:hidden">Subir fotos de tus productos</span>
            <input type="file" accept="image/jpeg,image/png,image/heic,image/heif" multiple className="sr-only" onChange={(e) => { elegirFotos(e.target.files); e.target.value = ''; }} />
          </label>
          <label className="sr-only" htmlFor="instruccion">Cuéntale a Catalia qué vendes</label>
          <textarea
            id="instruccion"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(); } }}
            rows={Math.min(5, Math.max(1, Math.ceil(texto.length / 60)))}
            placeholder={contado ? 'Tus productos y precios…' : 'Ej.: Tengo una pastelería, vendo torta de chocolate a 45…'}
            className="min-h-12 flex-1 resize-none rounded-xl border-0 bg-white px-3.5 py-3 text-base shadow-sm ring-1 ring-black/15 focus:ring-2 focus:ring-stone-900"
          />
          <Boton type="submit" className="h-12 shrink-0" cargando={pensando !== null} disabled={(texto.trim().length < 3 && fotos.length === 0) || pensando !== null}>
            Enviar
          </Boton>
        </div>
        <p className="mt-2 text-center text-xs text-stone-500">
          ¿Prefieres llenar los datos uno por uno?{' '}
          <button type="button" className="font-semibold underline" onClick={alUsarFormulario}>Usar el formulario</button>
        </p>
      </form>
    </div>
  );
}
