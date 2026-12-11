import { useState, type FormEvent } from 'react';
import type { Servicio } from '../servicio/tipos.ts';

/** Acceso con enlace mágico: sin contraseñas. */
export function Ingreso({ servicio }: { servicio: Servicio }) {
  const [correo, setCorreo] = useState('');
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'enviado' | 'error'>('listo');
  const [mensaje, setMensaje] = useState('');

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEstado('enviando');
    try {
      await servicio.enviarEnlace(correo.trim());
      setEstado('enviado');
    } catch (error) {
      setEstado('error');
      setMensaje((error as Error).message);
    }
  }

  return (
    <form onSubmit={enviar} className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-3xl font-bold">Crearticulo</h1>
      <p className="text-stone-600">De tus fotos a tu catálogo, con marca propia.</p>
      {estado === 'enviado' ? (
        <p role="status" className="rounded-md bg-green-50 p-3 text-green-900">Te enviamos un enlace a {correo}. Ábrelo desde este dispositivo para entrar.</p>
      ) : (
        <>
          <label className="block">Tu correo
            <input type="email" required className="mt-1 block w-full rounded-md border border-stone-300 px-3 py-2" value={correo} onChange={(e) => setCorreo(e.target.value)} />
          </label>
          <button type="submit" disabled={estado === 'enviando'} className="w-full rounded-md bg-stone-900 px-4 py-2 font-semibold text-white">
            Recibir enlace para entrar
          </button>
          {estado === 'error' && <p role="alert" className="text-sm text-red-700">{mensaje}</p>}
        </>
      )}
    </form>
  );
}
