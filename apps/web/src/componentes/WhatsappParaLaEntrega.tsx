import { useId, useState } from 'react';
import type { RedesSociales } from '@crearticulo/agents';
import { Aviso, Boton } from './ui.tsx';

/** Un número de WhatsApp que se puede escribir: al menos 7 dígitos (sin contar espacios, guiones ni el +). */
export function whatsappValido(texto: string): boolean {
  return texto.replace(/[\s\-().+]/g, '').replace(/\D/g, '').length >= 7;
}

/**
 * Antes de mandar el catálogo a un cliente, lo único que no puede faltar es
 * cómo escribir al negocio. Si el dueño no dio su WhatsApp, se le pide aquí,
 * justo encima de las descargas, en un solo campo; se guarda en sus contactos
 * y sale en el PDF y en cada imagen.
 */
export function WhatsappParaLaEntrega({ redes, alGuardar }: {
  redes: RedesSociales | null | undefined;
  alGuardar: (redes: RedesSociales) => Promise<void>;
}) {
  const id = useId();
  const [numero, setNumero] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState<string | null>(null);

  if (guardado) {
    return (
      <p role="status" className="flex animate-aparecer items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-950 ring-1 ring-emerald-200">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-emerald-700" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 10.5l3.2 3L15 6.5" />
        </svg>
        <span>Listo: tu WhatsApp {guardado} ya sale en tu catálogo y en tus imágenes.</span>
      </p>
    );
  }

  async function guardar() {
    const limpio = numero.trim();
    if (!whatsappValido(limpio)) {
      setError('Escribe tu número completo, por ejemplo 987 654 321.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await alGuardar({ ...(redes ?? {}), whatsapp: limpio } as RedesSociales);
      setGuardado(limpio);
    } catch (e) {
      setError(`No pudimos guardar tu WhatsApp: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-amber-300 sm:p-5">
      <form
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(e) => { e.preventDefault(); void guardar(); }}
        noValidate
      >
        <div className="space-y-2">
          <h2 id={`${id}-titulo`} className="text-lg font-semibold text-stone-900">¿A qué WhatsApp te escriben tus clientes?</h2>
          <p className="text-sm text-stone-600">Tu catálogo todavía no dice cómo pedirte. Escribe tu número y lo ponemos en el PDF y en cada imagen antes de que lo descargues.</p>
          <label htmlFor={`${id}-numero`} className="sr-only">Tu número de WhatsApp</label>
          <input
            id={`${id}-numero`}
            className="campo"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="987 654 321"
            value={numero}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => { setNumero(e.target.value); setError(null); }}
          />
        </div>
        <Boton type="submit" cargando={guardando}>Ponerlo en mi catálogo</Boton>
        {error && <Aviso id={`${id}-error`} tono="error" role="alert" className="sm:col-span-2">{error}</Aviso>}
      </form>
    </section>
  );
}
