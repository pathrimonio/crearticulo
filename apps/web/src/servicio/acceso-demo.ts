import { CAMINOS_DE_INGRESO, traducirErrorDeAcceso, type Acceso } from './acceso.ts';

/**
 * Ingreso en modo demo. Sin ?ingreso en la dirección entra directo, como
 * siempre. Con ?ingreso muestra la pantalla de ingreso y guarda las cuentas en
 * este navegador, para probarla sin Supabase:
 * ?ingreso=confirmar (crear cuenta pide confirmar el correo) y
 * ?ingreso=nueva (la página se abrió desde el enlace para cambiar la contraseña) y
 * ?ingreso=todo (muestra también Google y el enlace por correo, que están apagados).
 */
const CLAVE = 'crearticulo:demo-acceso';

interface EstadoAcceso {
  cuentas: Record<string, string>;
  sesion: string | null;
}

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function crearAccesoDemo(almacen: Almacen, ingreso: string | null): Acceso & { cerrarSesion(): void } {
  const leer = (): EstadoAcceso => {
    try {
      return { cuentas: {}, sesion: null, ...JSON.parse(almacen.getItem(CLAVE) ?? '{}') } as EstadoAcceso;
    } catch {
      return { cuentas: {}, sesion: null };
    }
  };
  const guardar = (estado: EstadoAcceso) => almacen.setItem(CLAVE, JSON.stringify(estado));
  const falla = (code: string): never => {
    throw new Error(traducirErrorDeAcceso({ code }));
  };
  const clave = (correo: string) => correo.trim().toLowerCase();
  let nueva = ingreso === 'nueva';

  return {
    async correoDeSesion() {
      if (ingreso === null) return 'demo';
      return leer().sesion;
    },
    async opcionesDeIngreso() {
      // ?ingreso=todo enciende Google y el enlace, para seguir probando ese código.
      const todo = ingreso === 'todo';
      return {
        google: todo || CAMINOS_DE_INGRESO.google,
        enlace: todo || CAMINOS_DE_INGRESO.enlace,
        confirmarCorreo: ingreso === 'confirmar',
        registroAbierto: true,
      };
    },
    async enviarEnlace() {},
    async entrarConGoogle() {
      guardar({ ...leer(), sesion: 'google@demo.pe' });
    },
    async entrarConContrasena(correo, contrasena) {
      const estado = leer();
      if (estado.cuentas[clave(correo)] !== contrasena) falla('invalid_credentials');
      guardar({ ...estado, sesion: clave(correo) });
    },
    async crearCuenta(correo, contrasena) {
      const estado = leer();
      if (estado.cuentas[clave(correo)] !== undefined) falla('user_already_exists');
      const cuentas = { ...estado.cuentas, [clave(correo)]: contrasena };
      if (ingreso === 'confirmar') {
        guardar({ ...estado, cuentas });
        return 'confirmar_correo';
      }
      guardar({ cuentas, sesion: clave(correo) });
      return 'dentro';
    },
    async recuperarContrasena() {},
    pideNuevaContrasena() {
      return nueva;
    },
    async cambiarContrasena(contrasena) {
      const estado = leer();
      const correo = estado.sesion ?? 'demo@crearticulo.pe';
      guardar({ cuentas: { ...estado.cuentas, [correo]: contrasena }, sesion: correo });
      nueva = false;
    },
    avisoAlVolver() {
      return null;
    },
    cerrarSesion() {
      guardar({ ...leer(), sesion: null });
    },
  };
}
