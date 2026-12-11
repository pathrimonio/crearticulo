import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AltaNegocio, type EstadoCoordinador, type Marca, type PasoAgente } from '@crearticulo/agents';
import type { FotosPorProducto, NegocioGuardado, Servicio, Situacion } from './tipos.ts';

/**
 * Servicio real: Supabase (Auth con enlace mágico, Postgres con RLS, Storage
 * para las fotos y Realtime para el avance) y la Edge Function coordinador.
 */
const SCHEMA = 'crearticulo';
const BUCKET = 'crearticulo-fotos';

export function crearServicioSupabase(url: string, claveAnonima: string): Servicio {
  // Crearticulo vive en el schema "crearticulo" del proyecto del portal y usa sus mismas cuentas.
  const db: SupabaseClient<any, any, any> = createClient(url, claveAnonima, { db: { schema: SCHEMA } });

  async function coordinador(cuerpo: Record<string, unknown>) {
    const { error } = await db.functions.invoke('crearticulo-coordinador', { body: cuerpo });
    if (error) {
      const contexto = (error as { context?: Response }).context;
      const detalle = contexto ? await contexto.json().catch(() => null) as { error?: string } | null : null;
      throw new Error(detalle?.error ?? error.message);
    }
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
    return {
      ejecucion: ejecucion as EstadoCoordinador | null,
      pasos: (pasos ?? []) as PasoAgente[],
      marcas: (marcas ?? []) as Marca[],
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
    async enviarEnlace(correo) {
      const { error } = await db.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: window.location.origin } });
      if (error) throw error;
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
      // RLS también filtra lo que llega por Realtime: solo cambios de su negocio.
      const canal = db.channel(`avance-${negocioId}`)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'ejecuciones', filter: `negocio_id=eq.${negocioId}` }, refrescar)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'marcas', filter: `negocio_id=eq.${negocioId}` }, refrescar)
        .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'pasos_agente' }, refrescar)
        .subscribe();
      return () => {
        activo = false;
        void db.removeChannel(canal);
      };
    },
    async reintentar(negocioId) {
      await coordinador({ accion: 'iniciar', negocio_id: negocioId });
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
  };
}
