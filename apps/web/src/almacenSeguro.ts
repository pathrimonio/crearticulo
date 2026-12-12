/**
 * Si el navegador no deja usar localStorage (modo privado estricto, una
 * página dentro de un marco aislado), la aplicación sigue con un almacén en
 * memoria: los datos duran mientras la pestaña esté abierta. Se importa antes
 * que todo lo demás.
 */
function disponible(): boolean {
  try {
    const prueba = '__crearticulo__';
    window.localStorage.setItem(prueba, prueba);
    window.localStorage.removeItem(prueba);
    return true;
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined' && !disponible()) {
  const datos = new Map<string, string>();
  const enMemoria: Storage = {
    get length() { return datos.size; },
    clear: () => datos.clear(),
    getItem: (k) => datos.get(String(k)) ?? null,
    key: (i) => [...datos.keys()][i] ?? null,
    removeItem: (k) => void datos.delete(String(k)),
    setItem: (k, v) => void datos.set(String(k), String(v)),
  };
  try {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: enMemoria });
  } catch {
    // Sin forma de reemplazarlo: cada parte maneja su propio error.
  }
}
