import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AltaNegocio, Composicion, fichasVigentes, piesDelPaso, piezasVigentes, type EstadoCoordinador, type Ficha, type Marca, type PasoAgente } from '@crearticulo/agents';
import { leerAjustesDeAuth, leerRetorno, OPCIONES_POR_DEFECTO, traducirErrorDeAcceso, type OpcionesDeIngreso } from './acceso.ts';
import type { Catalogo, CategoriaGuardada, FotosPorProducto, NegocioGuardado, PiezaGuardada, Servicio, Situacion } from './tipos.ts';

/**
 * Servicio real: Supabase (Auth con Google, contraseña o enlace mágico, Postgres con RLS, Storage
 * para las fotos y Realtime para el avance) y la Edge Function coordinador.
 */
const SCHEMA = 'crearticulo';
const BUCKET = 'crearticulo-fotos';

export function crearServicioSupabase(url: string, claveAnonima: string): Servicio {
  // Al volver de Google o de un enlace del correo, Supabase limpia la dirección: se lee antes.
  const retorno = leerRetorno(window.location.hash, window.location.search);
  let recuperacion = retorno.recuperacion;
  // Crearticulo vive en el schema "crearticulo" del proyecto del portal y usa sus mismas cuentas.
  const db: SupabaseClient<any, any, any> = createClient(url, claveAnonima, { db: { schema: SCHEMA } });
  db.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') recuperacion = true;
  });
  let opciones: Promise<OpcionesDeIngreso> | null = null;
  const volverAqui = () => window.location.origin;
  const falla = (error: unknown): never => {
    throw new Error(traducirErrorDeAcceso(error));
  };

  // Fichas y categorías no se publican por Realtime: cada ficha nueva del
  // Redactor llega junto con el cambio de su paso, y tras una edición del
  // dueño se vuelve a leer a mano.
  const refrescos = new Set<() => void>();

  async function coordinador<T = unknown>(cuerpo: Record<string, unknown>): Promise<T> {
    const { data, error } = await db.functions.invoke('crearticulo-coordinador', { body: cuerpo });
    if (error) {
      const contexto = (error as { context?: Response }).context;
      const detalle = contexto ? await contexto.json().catch(() => null) as { error?: string } | null : null;
      throw new Error(detalle?.error ?? error.message);
    }
    return data as T;
  }

  async function situacion(negocioId: string): Promise<Situacion> {
    const { data: ejecuciones } = await db
      .from('ejecuciones')
      .select('id, etapa, estado, rechazos_marca')
      .eq('negocio_id', negocioId)
      .order('created_at', { ascending: false })
      .limit(1);
    const ejecucion = ejecuciones?.[0] ?? null;
    const [{ data: pasos }, { data: marcas }] = await Promise.all([
      ejecucion
        ? db.from('pasos_agente').select('*').eq('ejecucion_id', ejecucion.id).order('created_at')
        : Promise.resolve({ data: [] }),
      db.from('marcas').select('*').eq('negocio_id', negocioId).order('version'),
    ]);
    // HU10: los pies del último paso listo del Maquetador.
    const maquetador = [...(pasos ?? [])].reverse().find((p) => p.agente === 'maquetador' && p.estado === 'listo');
    return {
      ejecucion: ejecucion as EstadoCoordinador | null,
      pasos: (pasos ?? []) as PasoAgente[],
      pies: maquetador ? piesDelPaso(maquetador.salida) : null,
      marcas: (marcas ?? []) as Marca[],
      catalogo: await catalogo(negocioId),
      piezas: await piezas(negocioId),
    };
  }

  /** HU09: la pieza vigente de cada producto. Una composición que no se puede leer se deja fuera. */
  async function piezas(negocioId: string): Promise<PiezaGuardada[]> {
    const { data } = await db.from('piezas')
      .select('id, producto_id, composicion, aprobada, created_at')
      .eq('negocio_id', negocioId);
    const validas: PiezaGuardada[] = [];
    for (const fila of data ?? []) {
      const composicion = Composicion.safeParse(fila.composicion);
      if (fila.producto_id && composicion.success) {
        validas.push({ ...(fila as Omit<PiezaGuardada, 'composicion'>), composicion: composicion.data });
      }
    }
    return piezasVigentes(validas);
  }

  /** HU06 y N1: secciones, fichas vigentes y tags. RLS solo deja ver lo del propio negocio. */
  async function catalogo(negocioId: string): Promise<Catalogo> {
    const { data: productos } = await db.from('productos').select('id').eq('negocio_id', negocioId);
    const ids = (productos ?? []).map((p) => p.id as string);
    if (ids.length === 0) return { categorias: [], fichas: [], tags: {} };
    const [{ data: categorias }, { data: fichas }, { data: tags }] = await Promise.all([
      db.from('categorias').select('id, nombre, orden, padre_id').eq('negocio_id', negocioId).order('orden'),
      db.from('fichas').select('*').in('producto_id', ids),
      db.from('producto_tags').select('producto_id, tags(nombre)').in('producto_id', ids),
    ]);
    const tagsDe: Record<string, string[]> = {};
    for (const fila of tags ?? []) {
      const nombre = (fila.tags as unknown as { nombre: string } | null)?.nombre;
      if (nombre) (tagsDe[fila.producto_id as string] ??= []).push(nombre);
    }
    return {
      categorias: (categorias ?? []) as CategoriaGuardada[],
      fichas: fichasVigentes((fichas ?? []) as Ficha[]),
      tags: tagsDe,
    };
  }

  function extension(nombre: string) {
    return (nombre.split('.').pop() ?? 'jpg').toLowerCase();
  }

  return {
    modo: 'supabase',
    async correoDeSesion() {
      const { data } = await db.auth.getSession();
      const usuario = data.session?.user;
      if (!usuario) return null;
      // La primera vez que entra, queda registrado como dueño en Crearticulo.
      await db.from('perfiles').upsert({ usuario_id: usuario.id }, { onConflict: 'usuario_id', ignoreDuplicates: true });
      return usuario.email ?? null;
    },
    opcionesDeIngreso() {
      // Ajustes públicos de Auth: el botón de Google aparece solo cuando el proveedor está activo.
      opciones ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: claveAnonima } })
        .then((r) => (r.ok ? r.json() : null))
        .then((ajustes) => (ajustes ? leerAjustesDeAuth(ajustes) : OPCIONES_POR_DEFECTO))
        .catch(() => OPCIONES_POR_DEFECTO);
      return opciones;
    },
    async enviarEnlace(correo) {
      const { error } = await db.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: volverAqui() } });
      if (error) falla(error);
    },
    async entrarConGoogle() {
      const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: volverAqui() } });
      if (error) falla(error);
    },
    async entrarConContrasena(correo, contrasena) {
      const { error } = await db.auth.signInWithPassword({ email: correo, password: contrasena });
      if (error) falla(error);
    },
    async crearCuenta(correo, contrasena) {
      const { data, error } = await db.auth.signUp({ email: correo, password: contrasena, options: { emailRedirectTo: volverAqui() } });
      if (error) falla(error);
      // Con la confirmación de correo activa, Supabase no avisa que el correo ya existe:
      // devuelve un usuario sin identidades.
      if (data.user && data.user.identities?.length === 0) falla({ code: 'user_already_exists' });
      return data.session ? 'dentro' : 'confirmar_correo';
    },
    async recuperarContrasena(correo) {
      const { error } = await db.auth.resetPasswordForEmail(correo, { redirectTo: volverAqui() });
      if (error) falla(error);
    },
    pideNuevaContrasena() {
      return recuperacion;
    },
    async cambiarContrasena(contrasena) {
      const { error } = await db.auth.updateUser({ password: contrasena });
      if (error) falla(error);
      recuperacion = false;
    },
    avisoAlVolver() {
      return retorno.error;
    },
    async salir() {
      await db.auth.signOut();
    },
    async negocioActual() {
      const { data: negocio } = await db.from('negocios').select('id, nombre, frase, rubro, moneda')
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!negocio) return null;
      const { data: productos } = await db.from('productos').select('id, tipo, nombre, precio, fotos(ruta, tipo)')
        .eq('negocio_id', negocio.id).eq('estado', 'activo').order('orden');
      const conFotos = await Promise.all((productos ?? []).map(async (p) => {
        const original = (p.fotos as { ruta: string; tipo: string }[]).find((f) => f.tipo === 'original');
        const firmada = original
          ? (await db.storage.from(BUCKET).createSignedUrl(original.ruta, 60 * 60)).data?.signedUrl ?? null
          : null;
        return { id: p.id, tipo: p.tipo === 'servicio' ? 'servicio' : 'producto', nombre: p.nombre, precio: p.precio === null ? null : Number(p.precio), foto_url: firmada };
      }));
      return { ...negocio, productos: conFotos } as NegocioGuardado;
    },
    async crearNegocio(alta, fotos: FotosPorProducto, logo) {
      const datos = AltaNegocio.parse(alta);
      const { data: negocio, error } = await db.from('negocios').insert({
        nombre: datos.negocio.nombre,
        frase: datos.negocio.frase,
        rubro: datos.negocio.rubro,
        publico: datos.negocio.publico ?? null,
        moneda: datos.negocio.moneda,
        redes_sociales: datos.negocio.redes_sociales,
        branding_previo: datos.negocio.branding_previo ?? null,
      }).select('id').single();
      if (error) throw error;

      if (logo) {
        const ruta = `${negocio.id}/branding/logo.${extension(logo.name)}`;
        const subida = await db.storage.from(BUCKET).upload(ruta, logo, { upsert: true });
        if (subida.error) throw subida.error;
        await db.from('negocios').update({
          branding_previo: { colores: [], tipografias: [], ...datos.negocio.branding_previo, logo_ruta: ruta },
        }).eq('id', negocio.id);
      }

      const { data: productos, error: e2 } = await db.from('productos')
        .insert(datos.productos.map((p, orden) => ({
          negocio_id: negocio.id, tipo: p.tipo, nombre: p.nombre, precio: p.precio ?? null, notas_dueno: p.notas_dueno ?? null, orden,
        })))
        .select('id, orden');
      if (e2) throw e2;

      for (const producto of productos) {
        for (const foto of fotos[producto.orden] ?? []) {
          const ruta = `${negocio.id}/${producto.id}/${crypto.randomUUID()}.${extension(foto.name)}`;
          const subida = await db.storage.from(BUCKET).upload(ruta, foto, { contentType: foto.type || undefined });
          if (subida.error) throw subida.error;
          const { error: e3 } = await db.from('fotos').insert({ producto_id: producto.id, tipo: 'original', ruta });
          if (e3) throw e3;
        }
      }

      await coordinador({ accion: 'iniciar', negocio_id: negocio.id });
      const guardado = await this.negocioActual();
      if (!guardado) throw new Error('No se pudo leer el negocio recién creado');
      return guardado;
    },
    observar(negocioId, alCambiar) {
      let activo = true;
      const refrescar = () => {
        void situacion(negocioId).then((s) => activo && alCambiar(s));
      };
      refrescar();
      refrescos.add(refrescar);
      // RLS también filtra lo que llega por Realtime: solo cambios de su negocio.
      const canal = db.channel(`avance-${negocioId}`)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'ejecuciones', filter: `negocio_id=eq.${negocioId}` }, refrescar)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'marcas', filter: `negocio_id=eq.${negocioId}` }, refrescar)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'pasos_agente' }, refrescar)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'piezas', filter: `negocio_id=eq.${negocioId}` }, refrescar)
        .subscribe();
      return () => {
        activo = false;
        refrescos.delete(refrescar);
        void db.removeChannel(canal);
      };
    },
    async reintentar(negocioId) {
      await coordinador({ accion: 'reintentar', negocio_id: negocioId });
    },
    async aprobarMarca(negocioId, marcaId) {
      await coordinador({ accion: 'aprobar_marca', negocio_id: negocioId, marca_id: marcaId });
    },
    async rechazarMarca(negocioId, marcaId, comentario) {
      await coordinador({ accion: 'rechazar_marca', negocio_id: negocioId, marca_id: marcaId, comentario });
    },
    async pedirOtraPropuesta(negocioId) {
      await coordinador({ accion: 'pedir_otra_propuesta', negocio_id: negocioId });
    },
    async guardarMarcaManual(negocioId, marca) {
      await coordinador({ accion: 'marca_manual', negocio_id: negocioId, marca });
    },
    async editarFicha(negocioId, productoId, ficha) {
      await coordinador({ accion: 'editar_ficha', negocio_id: negocioId, producto_id: productoId, ficha });
      for (const refrescar of refrescos) refrescar();
    },
    async moverProducto(negocioId, productoId, categoriaId) {
      await coordinador({ accion: 'mover_producto', negocio_id: negocioId, producto_id: productoId, categoria_id: categoriaId });
      for (const refrescar of refrescos) refrescar();
    },
    async fichasRevisadas(negocioId) {
      await coordinador({ accion: 'fichas_revisadas', negocio_id: negocioId });
    },
    async decidirPieza(negocioId, piezaId, decision, comentario) {
      await coordinador({ accion: 'decidir_pieza', negocio_id: negocioId, pieza_id: piezaId, decision, ...(comentario ? { comentario } : {}) });
      for (const refrescar of refrescos) refrescar();
    },
    async aprobarTodasLasPiezas(negocioId) {
      await coordinador({ accion: 'aprobar_todas', negocio_id: negocioId });
      for (const refrescar of refrescos) refrescar();
    },
    async imagenesRevisadas(negocioId) {
      await coordinador({ accion: 'imagenes_revisadas', negocio_id: negocioId });
    },
    async registrarExportacion(negocioId, tipo, archivo) {
      return coordinador<{ marca_version: number }>({ accion: 'registrar_exportacion', negocio_id: negocioId, tipo, archivo });
    },
    async reanudar(negocioId) {
      await coordinador({ accion: 'reanudar', negocio_id: negocioId });
    },
  };
}
