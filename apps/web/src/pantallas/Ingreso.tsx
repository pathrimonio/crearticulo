import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Aviso, Boton, MarcaCrearticulo } from '../componentes/ui.tsx';
import { OPCIONES_POR_DEFECTO, problemaConContrasena, type OpcionesDeIngreso } from '../servicio/acceso.ts';
import type { Servicio } from '../servicio/tipos.ts';

type Modo = 'entrar' | 'crear' | 'recuperar' | 'enlace';
type Estado = { tipo: 'listo' } | { tipo: 'enviando' } | { tipo: 'error'; mensaje: string } | { tipo: 'aviso'; mensaje: string };

const enlace = 'rounded text-sm font-medium text-stone-700 underline decoration-stone-300 underline-offset-4 hover:text-stone-950 hover:decoration-stone-700';

const DETALLE: Record<Modo, string> = {
  entrar: 'Sigue armando tu catálogo donde lo dejaste.',
  crear: 'En pocos minutos tendrás una marca y un catálogo para compartir.',
  recuperar: 'Te enviamos un enlace para elegir una contraseña nueva.',
  enlace: 'Te enviamos un enlace para entrar sin contraseña.',
};

/** Un campo de contraseña con un botón para verla mientras se escribe. */
function CampoDeContrasena({ etiqueta, valor, alCambiar, autoComplete, ayuda }: {
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  autoComplete: string;
  ayuda?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="etiqueta">{etiqueta}</label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required
          autoComplete={autoComplete}
          className="campo pr-20"
          value={valor}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          onChange={(e) => alCambiar(e.target.value)}
        />
        <button
          type="button"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-1.5 my-auto h-8 rounded-lg px-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
        >
          {visible ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {ayuda && <p id={`${id}-ayuda`} className="ayuda">{ayuda}</p>}
    </div>
  );
}

const TITULOS: Record<Modo, string> = {
  entrar: 'Entra a tu cuenta',
  crear: 'Crea tu cuenta',
  recuperar: 'Recupera tu contraseña',
  enlace: 'Entra con un enlace',
};

/** Ingreso con correo y contraseña. Google y el enlace por correo se muestran solo si están encendidos. */
export function Ingreso({ servicio, alEntrar }: { servicio: Servicio; alEntrar: () => void }) {
  const [modo, setModo] = useState<Modo>('entrar');
  const [opciones, setOpciones] = useState<OpcionesDeIngreso>(OPCIONES_POR_DEFECTO);
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [repetida, setRepetida] = useState('');
  const [estado, setEstado] = useState<Estado>(() => {
    const aviso = servicio.avisoAlVolver();
    return aviso ? { tipo: 'error', mensaje: aviso } : { tipo: 'listo' };
  });

  useEffect(() => {
    let vigente = true;
    void servicio.opcionesDeIngreso().then((o) => vigente && setOpciones(o));
    return () => {
      vigente = false;
    };
  }, [servicio]);

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo);
    setContrasena('');
    setRepetida('');
    setEstado({ tipo: 'listo' });
  }

  async function intentar(accion: () => Promise<string | void>) {
    setEstado({ tipo: 'enviando' });
    try {
      const aviso = await accion();
      setEstado(aviso ? { tipo: 'aviso', mensaje: aviso } : { tipo: 'listo' });
    } catch (error) {
      setEstado({ tipo: 'error', mensaje: (error as Error).message });
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const limpio = correo.trim();
    void intentar(async () => {
      if (modo === 'entrar') {
        await servicio.entrarConContrasena(limpio, contrasena);
        alEntrar();
        return;
      }
      if (modo === 'crear') {
        const problema = problemaConContrasena(contrasena, repetida);
        if (problema) throw new Error(problema);
        const resultado = await servicio.crearCuenta(limpio, contrasena);
        if (resultado === 'dentro') return void alEntrar();
        return `Creamos tu cuenta. Te enviamos un correo a ${limpio}: ábrelo para confirmarlo y luego entra con tu contraseña.`;
      }
      if (modo === 'recuperar') {
        await servicio.recuperarContrasena(limpio);
        return `Si ${limpio} tiene cuenta, te llegará un enlace para elegir una contraseña nueva.`;
      }
      await servicio.enviarEnlace(limpio);
      return `Te enviamos un enlace a ${limpio}. Ábrelo desde este dispositivo para entrar.`;
    });
  }

  const enviando = estado.tipo === 'enviando';
  const boton: Record<Modo, string> = {
    entrar: 'Entrar',
    crear: 'Crear cuenta',
    recuperar: 'Enviarme el enlace',
    enlace: 'Recibir enlace para entrar',
  };

  return (
    <Marco>
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">{TITULOS[modo]}</h2>
        <p className="text-sm text-stone-600">{DETALLE[modo]}</p>
      </div>
      {opciones.google && (modo === 'entrar' || modo === 'crear') && (
        <>
          <Boton
            variante="secundario"
            disabled={enviando}
            className="w-full"
            onClick={() => void intentar(async () => {
              await servicio.entrarConGoogle();
              alEntrar();
            })}
          >
            <span aria-hidden className="font-bold text-blue-600">G</span> Continuar con Google
          </Boton>
          <p className="flex items-center gap-3 text-xs text-stone-500 before:h-px before:flex-1 before:bg-stone-200 after:h-px after:flex-1 after:bg-stone-200">o con tu correo</p>
        </>
      )}
      <form onSubmit={enviar} className="space-y-4">
        <label className="etiqueta">Tu correo
          <input type="email" required autoComplete="email" inputMode="email" className="campo" placeholder="nombre@correo.com" value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </label>
        {(modo === 'entrar' || modo === 'crear') && (
          <CampoDeContrasena
            etiqueta="Contraseña"
            valor={contrasena}
            alCambiar={setContrasena}
            autoComplete={modo === 'crear' ? 'new-password' : 'current-password'}
            ayuda={modo === 'crear' ? 'Al menos 8 caracteres.' : undefined}
          />
        )}
        {modo === 'crear' && (
          <CampoDeContrasena etiqueta="Repite la contraseña" valor={repetida} alCambiar={setRepetida} autoComplete="new-password" />
        )}
        {modo === 'recuperar' && (
          <p className="text-sm text-stone-600">También sirve si siempre entraste con enlace y quieres tener una contraseña.</p>
        )}
        <Boton type="submit" cargando={enviando} tamano="lg" className="w-full">{boton[modo]}</Boton>
      </form>
      <Mensaje estado={estado} />
      <nav className="flex flex-col items-start gap-2.5 border-t border-stone-100 pt-4" aria-label="Otras formas de entrar">
        {modo === 'entrar' && (
          <>
            {opciones.registroAbierto && <button type="button" className={enlace} onClick={() => cambiarModo('crear')}>¿No tienes cuenta? Créala</button>}
            <button type="button" className={enlace} onClick={() => cambiarModo('recuperar')}>¿Olvidaste tu contraseña?</button>
            {opciones.enlace && <button type="button" className={enlace} onClick={() => cambiarModo('enlace')}>Prefiero recibir un enlace por correo</button>}
          </>
        )}
        {modo !== 'entrar' && (
          <button type="button" className={enlace} onClick={() => cambiarModo('entrar')}>Volver a entrar con contraseña</button>
        )}
      </nav>
    </Marco>
  );
}

/** Se abre desde el enlace del correo para elegir una contraseña nueva. */
export function NuevaContrasena({ servicio, alTerminar }: { servicio: Servicio; alTerminar: () => void }) {
  const [contrasena, setContrasena] = useState('');
  const [repetida, setRepetida] = useState('');
  const [estado, setEstado] = useState<Estado>({ tipo: 'listo' });

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const problema = problemaConContrasena(contrasena, repetida);
    if (problema) return setEstado({ tipo: 'error', mensaje: problema });
    setEstado({ tipo: 'enviando' });
    try {
      await servicio.cambiarContrasena(contrasena);
      alTerminar();
    } catch (error) {
      setEstado({ tipo: 'error', mensaje: (error as Error).message });
    }
  }

  return (
    <Marco>
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Elige tu contraseña nueva</h2>
        <p className="text-sm text-stone-600">Úsala desde ahora para entrar a Crearticulo.</p>
      </div>
      <form onSubmit={guardar} className="space-y-4">
        <CampoDeContrasena etiqueta="Contraseña nueva" valor={contrasena} alCambiar={setContrasena} autoComplete="new-password" ayuda="Al menos 8 caracteres." />
        <CampoDeContrasena etiqueta="Repite la contraseña" valor={repetida} alCambiar={setRepetida} autoComplete="new-password" />
        <Boton type="submit" cargando={estado.tipo === 'enviando'} tamano="lg" className="w-full">Guardar contraseña</Boton>
      </form>
      <Mensaje estado={estado} />
    </Marco>
  );
}

/** Lo que se gana con Crearticulo, a la vista mientras se entra. */
const BENEFICIOS = [
  { titulo: 'Lo cuentas en una frase', texto: 'Cómo se llama tu negocio, qué vendes y a qué precio, como se lo contarías a un amigo. Si tienes fotos, súbelas.' },
  { titulo: 'Tu equipo de IA trabaja solo', texto: 'Cinco ayudantes se pasan el trabajo: tu marca, el orden, las fichas, las imágenes y el catálogo. Tú solo eliges fotos y colores.' },
  { titulo: 'Listo para tu primer cliente', texto: 'Catálogo en PDF con tu WhatsApp, imágenes para tus redes y un plan de publicaciones.' },
];

/** Lo que hace Crearticulo, dicho en una línea: lo que tú das y lo que recibes. */
const PROMESA = 'Cuéntale a Catalia qué vendes. Su equipo arma tu marca, escribe tus fichas, prepara tus imágenes y te entrega el catálogo listo para mandar.';

/** El titular, igual en escritorio y en el celular. */
const TITULAR = 'Escribe qué vendes y recibe tu catálogo terminado.';

function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="puntos relative hidden overflow-hidden bg-stone-950 p-12 text-white lg:flex lg:flex-col lg:justify-between lg:gap-12">
        <MarcaCrearticulo claro />
        <div className="relative space-y-8">
          <div className="max-w-md space-y-4">
            <p className="font-display text-4xl font-semibold leading-[1.08] tracking-tight xl:text-[3.4rem]">{TITULAR}</p>
            <p className="text-pretty text-base leading-relaxed text-stone-300">{PROMESA}</p>
          </div>
          <ul className="max-w-md space-y-4">
            {BENEFICIOS.map((b, i) => (
              <li key={b.titulo} className="flex gap-4">
                <span aria-hidden="true" className="w-6 shrink-0 font-display text-2xl font-semibold leading-none text-orange-300 tabular-nums">{i + 1}</span>
                <span>
                  <span className="block font-semibold">{b.titulo}</span>
                  <span className="text-sm text-stone-300">{b.texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <MuestraDeCatalogo />
      </aside>
      <section className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm space-y-6">
          <div className="space-y-2 lg:hidden">
            <MarcaCrearticulo />
            <p className="font-display text-2xl font-semibold leading-tight tracking-tight">{TITULAR}</p>
            <p className="text-pretty text-sm leading-relaxed text-stone-600">{PROMESA}</p>
          </div>
          <h1 className="sr-only">Crearticulo</h1>
          <div className="space-y-5 rounded-2xl bg-white p-6 shadow-xl shadow-stone-900/5 ring-1 ring-stone-900/10 sm:p-8">
            {children}
          </div>
          <p className="text-center text-xs text-stone-500">Tus fotos y datos solo los ves tú.</p>
        </div>
      </section>
    </div>
  );
}

/** Una vista decorativa de lo que se obtiene: dos fichas de catálogo de ejemplo. */
function MuestraDeCatalogo() {
  return (
    <div aria-hidden="true" className="relative flex gap-4 pb-4 [@media(max-height:880px)]:hidden">
      {[
        { nombre: 'Torta de fudge', precio: 'S/ 75.00', fondo: '#7C2D12', claro: '#FED7AA' },
        { nombre: 'Pie de manzana', precio: 'S/ 48.00', fondo: '#14532D', claro: '#BBF7D0' },
      ].map((f, i) => (
        <div key={f.nombre} className={`w-44 overflow-hidden rounded-xl bg-white text-stone-900 shadow-2xl ${i === 0 ? '-rotate-3' : 'translate-y-4 rotate-2'}`}>
          <div className="flex h-24 items-end justify-center" style={{ background: `radial-gradient(circle at 50% 40%, #FFFFFF, ${f.claro})` }}>
            <div className="mb-3 h-12 w-16 rounded-t-full shadow-lg" style={{ background: f.fondo }} />
          </div>
          <div className="space-y-1 p-3">
            <p className="text-sm font-bold">{f.nombre}</p>
            <p className="inline-block rounded px-1.5 text-xs font-semibold text-white" style={{ background: f.fondo }}>{f.precio}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function Mensaje({ estado }: { estado: Estado }) {
  if (estado.tipo === 'error') return <Aviso tono="error" role="alert">{estado.mensaje}</Aviso>;
  if (estado.tipo === 'aviso') return <Aviso tono="exito" role="status">{estado.mensaje}</Aviso>;
  return null;
}
