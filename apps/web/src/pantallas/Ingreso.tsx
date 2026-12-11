import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { OPCIONES_POR_DEFECTO, problemaConContrasena, type OpcionesDeIngreso } from '../servicio/acceso.ts';
import type { Servicio } from '../servicio/tipos.ts';

type Modo = 'entrar' | 'crear' | 'recuperar' | 'enlace';
type Estado = { tipo: 'listo' } | { tipo: 'enviando' } | { tipo: 'error'; mensaje: string } | { tipo: 'aviso'; mensaje: string };

const campo = 'mt-1 block w-full rounded-md border border-stone-300 px-3 py-2';
const principal = 'w-full rounded-md bg-stone-900 px-4 py-2 font-semibold text-white disabled:opacity-60';
const enlace = 'text-sm text-stone-700 underline';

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
      <h2 className="text-lg font-semibold">{TITULOS[modo]}</h2>
      {opciones.google && (modo === 'entrar' || modo === 'crear') && (
        <>
          <button
            type="button"
            disabled={enviando}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 font-semibold disabled:opacity-60"
            onClick={() => void intentar(async () => {
              await servicio.entrarConGoogle();
              alEntrar();
            })}
          >
            <span aria-hidden className="font-bold text-blue-600">G</span> Continuar con Google
          </button>
          <p className="text-center text-xs text-stone-500">o con tu correo</p>
        </>
      )}
      <form onSubmit={enviar} className="space-y-4">
        <label className="block">Tu correo
          <input type="email" required autoComplete="email" className={campo} value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </label>
        {(modo === 'entrar' || modo === 'crear') && (
          <label className="block">Contraseña
            <input
              type="password"
              required
              autoComplete={modo === 'crear' ? 'new-password' : 'current-password'}
              className={campo}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
            />
          </label>
        )}
        {modo === 'crear' && (
          <label className="block">Repite la contraseña
            <input type="password" required autoComplete="new-password" className={campo} value={repetida} onChange={(e) => setRepetida(e.target.value)} />
          </label>
        )}
        {modo === 'recuperar' && (
          <p className="text-sm text-stone-600">También sirve si siempre entraste con enlace y quieres tener una contraseña.</p>
        )}
        <button type="submit" disabled={enviando} className={principal}>{boton[modo]}</button>
      </form>
      <Mensaje estado={estado} />
      <nav className="flex flex-col items-start gap-2" aria-label="Otras formas de entrar">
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
      <h2 className="text-lg font-semibold">Elige tu contraseña nueva</h2>
      <form onSubmit={guardar} className="space-y-4">
        <label className="block">Contraseña nueva
          <input type="password" required autoComplete="new-password" className={campo} value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
        </label>
        <label className="block">Repite la contraseña
          <input type="password" required autoComplete="new-password" className={campo} value={repetida} onChange={(e) => setRepetida(e.target.value)} />
        </label>
        <button type="submit" disabled={estado.tipo === 'enviando'} className={principal}>Guardar contraseña</button>
      </form>
      <Mensaje estado={estado} />
    </Marco>
  );
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-3xl font-bold">Crearticulo</h1>
      <p className="text-stone-600">De tus fotos a tu catálogo, con marca propia.</p>
      {children}
    </section>
  );
}

function Mensaje({ estado }: { estado: Estado }) {
  if (estado.tipo === 'error') return <p role="alert" className="text-sm text-red-700">{estado.mensaje}</p>;
  if (estado.tipo === 'aviso') return <p role="status" className="rounded-md bg-green-50 p-3 text-green-900">{estado.mensaje}</p>;
  return null;
}
