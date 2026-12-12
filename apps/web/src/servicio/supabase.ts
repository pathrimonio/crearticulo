import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { FOTOS_DE_GALERIA, AltaNegocio, CambioEntendido, EncargoEntendido, busquedasDisponibles, IDEA_MAXIMA, type ResultadoDeFotosParaNuevo, TOPE_DE_BUSQUEDAS_DE_FOTOS, type ResultadoDeBusquedaDeFotos, InspiracionWeb, leerInspiraciones, type RespuestaDeInspiracion, type CostoDeLlamada, Composicion, DisponibilidadDeNiveles, EscenaGuardada, fichasVigentes, fotoParaDisenar, piesDelPaso, piezasVigentes, posicionAGuardar, problemaDeFotoSubida, RecetaDeFlyer, Recorte, RedesSociales, resultadosDeBusqueda, type ResultadoDeFoto, type EstadoCoordinador, type FotoDelProducto, type ImagenEncontrada, type Ficha, type Marca, type PasoAgente } from '@crearticulo/agents';
import { leerAjustesDeAuth, leerRetorno, OPCIONES_POR_DEFECTO, traducirErrorDeAcceso, type OpcionesDeIngreso } from './acceso.ts';
import type { CalificacionDePieza, EstructuraDelRubro } from '@crearticulo/templates/descargas';
import { LARGO_DE_INSIGNIA, nombreDeSeccion } from './tipos.ts';
import { leerProductoNuevo } from './productoNuevo.ts';
import type { ProductoEntrada } from '@crearticulo/agents';
import { cambioConReglas, encargoConReglas, miniaturas } from './jefe.ts';
import type { Catalogo, CategoriaGuardada, EscenaConUrl, FotoDeGaleria, FotosPorProducto, NegocioGuardado, PiezaGuardada, ProductoNuevo, ResultadoDelLote, Servicio, Situacion } from './tipos.ts';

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
  // Vuelve a la dirección de la app, también si se sirve en una subcarpeta (GitHub Pages).
  const volverAqui = () => new URL(import.meta.env.BASE_URL, window.location.origin).href;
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
      ...(await imagenesEncontradas(negocioId)),
      busquedas: resultadosDeBusqueda(pasos ?? []),
      escenas: await escenas(negocioId),
      ...(await fotosAgregadas(negocioId)),
    };
  }

  /**
   * Las otras fotos de internet de cada producto (su galería), con el crédito de
   * cada una. Si la base todavía no tiene la galería, no hay ninguna.
   */
  async function galeriasDe(productoIds: string[]): Promise<Map<string, FotoDeGaleria[]>> {
    const galerias = new Map<string, FotoDeGaleria[]>();
    if (productoIds.length === 0) return galerias;
    const { data: fotos, error } = await db.from('fotos')
      .select('producto_id, ruta, pagina_url, dominio, fuente, licencia, autor, created_at')
      .eq('tipo', 'galeria').in('producto_id', productoIds).order('created_at');
    if (error || !fotos?.length) return galerias;
    const { data: firmadas } = await db.storage.from(BUCKET).createSignedUrls(fotos.map((f) => f.ruta as string), 60 * 60);
    const urlDe = new Map((firmadas ?? []).map((f) => [f.path, f.signedUrl]));
    for (const foto of fotos) {
      const url = urlDe.get(foto.ruta as string);
      if (!url) continue;
      const lista = galerias.get(foto.producto_id as string) ?? [];
      if (lista.length >= FOTOS_DE_GALERIA - 1) continue;
      lista.push({
        url, dominio: foto.dominio ?? null, pagina_url: foto.pagina_url ?? null,
        fuente: foto.fuente ?? null, licencia: foto.licencia ?? null, autor: foto.autor ?? null,
      });
      galerias.set(foto.producto_id as string, lista);
    }
    return galerias;
  }

  /**
   * Productos guardados sin imagen: la última foto que subió el dueño de cada
   * producto, y cuántas veces buscó fotos en internet (cada búsqueda queda en costos_api).
   */
  async function fotosAgregadas(negocioId: string): Promise<Pick<Situacion, 'fotos_subidas' | 'fotos_con_ia' | 'busquedas_de_fotos'>> {
    const [{ data: fotos }, { data: busquedas }] = await Promise.all([
      db.from('fotos').select('producto_id, ruta, tipo, procedencia, aprobada, created_at, productos!inner(negocio_id)')
        .eq('productos.negocio_id', negocioId).in('tipo', ['original', 'ilustrativa']).order('created_at'),
      db.from('costos_api').select('producto_id, imagenes').eq('negocio_id', negocioId).eq('agente', 'fotos').eq('servicio', 'tavily'),
    ]);
    const ultima = new Map<string, string>();
    const conIa = new Map<string, string>();
    for (const foto of fotos ?? []) {
      if (foto.tipo === 'original') ultima.set(foto.producto_id as string, foto.ruta as string);
      else if (foto.procedencia === 'ia' && foto.aprobada === true) conIa.set(foto.producto_id as string, foto.ruta as string);
    }
    const rutas = [...ultima.values(), ...conIa.values()];
    const { data: firmadas } = rutas.length
      ? await db.storage.from(BUCKET).createSignedUrls(rutas, 60 * 60)
      : { data: [] as { path: string | null; signedUrl: string }[] };
    const urlDe = new Map((firmadas ?? []).map((f) => [f.path, f.signedUrl]));
    const fotos_subidas: Record<string, string> = {};
    for (const [productoId, ruta] of ultima) {
      const url = urlDe.get(ruta);
      if (url) fotos_subidas[productoId] = url;
    }
    const fotos_con_ia: Record<string, string> = {};
    for (const [productoId, ruta] of conIa) {
      const url = urlDe.get(ruta);
      if (url) fotos_con_ia[productoId] = url;
    }
    // Las búsquedas que no trajeron fotos (imagenes = 0) no se descuentan.
    const anotadas = new Map<string, { imagenes: number | null }[]>();
    for (const fila of busquedas ?? []) {
      if (!fila.producto_id) continue;
      const lista = anotadas.get(fila.producto_id as string) ?? [];
      lista.push({ imagenes: fila.imagenes as number | null });
      anotadas.set(fila.producto_id as string, lista);
    }
    const busquedas_de_fotos: Record<string, number> = {};
    for (const [productoId, filas] of anotadas) {
      busquedas_de_fotos[productoId] = TOPE_DE_BUSQUEDAS_DE_FOTOS - busquedasDisponibles(filas).restantes;
    }
    return { fotos_subidas, fotos_con_ia, busquedas_de_fotos };
  }

  async function fotosFn<T = unknown>(cuerpo: Record<string, unknown>): Promise<T> {
    const { data, error } = await db.functions.invoke('crearticulo-fotos', { body: cuerpo });
    if (error) {
      const contexto = (error as { context?: Response }).context;
      const detalle = contexto ? await contexto.json().catch(() => null) as { error?: string } | null : null;
      throw new Error(detalle?.error ?? 'No pudimos hablar con el servicio de fotos. Intenta de nuevo.');
    }
    return data as T;
  }

  /** Las escenas con IA de cada producto, con direcciones firmadas. Sin la tabla, ninguna. */
  async function escenas(negocioId: string): Promise<Record<string, EscenaConUrl[]>> {
    const { data, error } = await db.from('escenas').select('*').eq('negocio_id', negocioId).order('created_at');
    if (error || !data?.length) return {};
    const validas = data.map((f) => EscenaGuardada.safeParse(f)).filter((r) => r.success).map((r) => r.data);
    const rutas = validas.map((e) => e.ruta).filter((r): r is string => Boolean(r));
    const { data: firmadas } = rutas.length
      ? await db.storage.from(BUCKET).createSignedUrls(rutas, 60 * 60)
      : { data: [] as { path: string | null; signedUrl: string }[] };
    const urlDe = new Map((firmadas ?? []).map((f) => [f.path, f.signedUrl]));
    const porProducto: Record<string, EscenaConUrl[]> = {};
    for (const escena of validas) {
      (porProducto[escena.producto_id] ??= []).push({ ...escena, url: escena.ruta ? urlDe.get(escena.ruta) ?? null : null });
    }
    return porProducto;
  }

  async function escenasFn<T = unknown>(cuerpo: Record<string, unknown>): Promise<T> {
    const { data, error } = await db.functions.invoke('crearticulo-escenas', { body: cuerpo });
    if (error) {
      const contexto = (error as { context?: Response }).context;
      const detalle = contexto ? await contexto.json().catch(() => null) as { error?: string } | null : null;
      throw new Error(detalle?.error ?? 'No pudimos hablar con el servicio de escenas. Intenta de nuevo.');
    }
    return data as T;
  }

  /** Una dirección firmada por una hora para ver una foto del bucket privado. */
  async function firmar(ruta: string): Promise<string | null> {
    return (await db.storage.from(BUCKET).createSignedUrl(ruta, 60 * 60)).data?.signedUrl ?? null;
  }

  /** El lugar al final del catálogo para el próximo producto. */
  async function siguienteOrden(negocioId: string): Promise<number> {
    const { data: ultimo } = await db.from('productos').select('orden').eq('negocio_id', negocioId)
      .order('orden', { ascending: false }).limit(1).maybeSingle();
    return (ultimo?.orden ?? -1) + 1;
  }

  /** Guarda un producto nuevo con su foto (la suya, la de internet o la creada con IA), sin avisar todavía al equipo. */
  async function guardarProductoNuevo(negocioId: string, nuevo: ProductoNuevo, datos: ProductoEntrada, orden: number) {
    const comercial = datos.es_comercial && datos.tipo === 'producto';
    const { data: producto, error } = await db.from('productos').insert({
      negocio_id: negocioId, tipo: datos.tipo, nombre: datos.nombre, precio: datos.precio ?? null,
      notas_dueno: datos.notas_dueno ?? null, orden, es_comercial: comercial, marca_modelo: comercial ? datos.marca_modelo ?? null : null,
    }).select('id').single();
    if (error) throw new Error('No pudimos guardar el producto. Intenta de nuevo.');
    let fotoUrl: string | null = null;
    if (nuevo.foto) {
      // La foto se guarda antes de avisar al coordinador, para que el Diseñador la use.
      const ruta = `${negocioId}/${producto.id}/${crypto.randomUUID()}.${extension(nuevo.foto.name)}`;
      const subida = await db.storage.from(BUCKET).upload(ruta, nuevo.foto, { contentType: nuevo.foto.type || undefined });
      if (subida.error) throw new Error('Guardamos el producto, pero no pudimos subir la foto. Súbela desde Imágenes.');
      const { error: e2 } = await db.from('fotos').insert({ producto_id: producto.id, tipo: 'original', ruta });
      if (e2) throw new Error('Guardamos el producto, pero no pudimos guardar la foto. Súbela desde Imágenes.');
      fotoUrl = await firmar(ruta);
    }
    // La foto de internet o la creada con IA también queda antes de avisar al
    // coordinador. Si no sale, el producto sigue su camino y se avisa.
    let aviso: string | undefined;
    if (!nuevo.foto && nuevo.foto_encontrada) {
      try {
        await fotosFn({ accion: 'adoptar_encontrada', negocio_id: negocioId, producto_id: producto.id, foto: nuevo.foto_encontrada });
        fotoUrl = nuevo.foto_encontrada.imagen_url;
      } catch (e) {
        aviso = `Agregamos ${datos.nombre}, pero no pudimos guardar la foto elegida (${(e as Error).message}) Elige otra desde Imágenes.`;
      }
      // Las otras fotos que eligió van a la galería de su ficha; si fallan, el producto sigue igual.
      const extra = (nuevo.fotos_extra ?? []).slice(0, FOTOS_DE_GALERIA - 1);
      if (!aviso && extra.length > 0) {
        try {
          const { fallidas } = await fotosFn<{ guardadas: number; fallidas: string[] }>({ accion: 'adoptar_galeria', negocio_id: negocioId, producto_id: producto.id, fotos: extra });
          if (fallidas.length > 0) aviso = `Agregamos ${datos.nombre}. ${fallidas.length === 1 ? 'Una de las fotos que elegiste no se pudo guardar' : `${fallidas.length} de las fotos que elegiste no se pudieron guardar`}; la principal quedó bien.`;
        } catch (e) {
          aviso = `Agregamos ${datos.nombre} con su foto principal, pero no pudimos guardar las otras fotos (${(e as Error).message}).`;
        }
      }
    } else if (!nuevo.foto && nuevo.foto_con_ia) {
      try {
        // La escena ya conoce el nombre: la descripción le dice cómo es.
        const idea = datos.notas_dueno?.trim().slice(0, IDEA_MAXIMA);
        const { escena } = await escenasFn<{ escena: { id: string } }>({ accion: 'generar', negocio_id: negocioId, producto_id: producto.id, ...(idea ? { idea } : {}) });
        await fotosFn({ accion: 'adoptar_escena', negocio_id: negocioId, escena_id: escena.id });
      } catch (e) {
        aviso = `Agregamos ${datos.nombre}, pero no pudimos crear su foto con IA (${(e as Error).message}) Créala o súbela desde Imágenes.`;
      }
    }
    return {
      id: producto.id as string, tipo: datos.tipo, nombre: datos.nombre, precio: datos.precio ?? null, foto_url: fotoUrl,
      es_comercial: comercial, marca_modelo: comercial ? datos.marca_modelo ?? null : null, insignia: null,
      ...(aviso ? { aviso } : {}),
    };
  }

  /** Le avisa al coordinador que llegó un producto, para que el Redactor escriba su ficha y el Diseñador prepare su imagen. */
  async function avisarProductoAgregado(negocioId: string, productoId: string, categoriaId: string | null): Promise<void> {
    const pedido = { accion: 'agregar_producto', negocio_id: negocioId, producto_id: productoId, categoria_id: categoriaId };
    try {
      await coordinador(pedido);
    } catch (e) {
      // Si otro cambio movió el avance justo en ese momento, el coordinador pide repetir: se repite una vez.
      if (!/vuelve a intentarlo/i.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, 400));
      await coordinador(pedido);
    }
  }

  /** US-CRE-21: las fotos que encontró el Buscador, y la copia de la que aprobó el dueño. */
  async function imagenesEncontradas(negocioId: string): Promise<Pick<Situacion, 'imagenes_encontradas' | 'fotos_de_la_marca'>> {
    const { data } = await db.from('imagenes_encontradas')
      .select('id, producto_id, imagen_url, pagina_url, pagina_titulo, dominio, origen, de_la_marca, estado, created_at, fotos!imagenes_encontradas_foto_id_fkey(ruta)')
      .eq('negocio_id', negocioId)
      .order('created_at');
    const imagenes: ImagenEncontrada[] = [];
    const fotos: Record<string, string> = {};
    for (const fila of data ?? []) {
      const { fotos: copia, ...imagen } = fila as typeof fila & { fotos: { ruta: string } | null };
      imagenes.push({ ...imagen, pagina_titulo: imagen.pagina_titulo ?? '' } as ImagenEncontrada);
      if (imagen.estado === 'aprobada' && copia?.ruta) {
        const firmada = await firmar(copia.ruta);
        if (firmada) fotos[imagen.producto_id as string] = firmada;
      }
    }
    return { imagenes_encontradas: imagenes, fotos_de_la_marca: fotos };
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
    const vigentes = piezasVigentes(validas);
    // Los recortes y escenas del dueño se ven con direcciones firmadas, todas en un solo pedido.
    const rutas = vigentes.flatMap((p) => [p.composicion.recorte?.ruta, p.composicion.escena?.ruta]).filter((r): r is string => Boolean(r));
    if (rutas.length === 0) return vigentes;
    const { data: firmadas } = await db.storage.from(BUCKET).createSignedUrls(rutas, 60 * 60);
    const urlDe = new Map((firmadas ?? []).map((f) => [f.path, f.signedUrl]));
    return vigentes.map((p) => ({
      ...p,
      ...(p.composicion.recorte ? { recorte_url: urlDe.get(p.composicion.recorte.ruta) ?? null } : {}),
      ...(p.composicion.escena ? { escena_url: urlDe.get(p.composicion.escena.ruta) ?? null } : {}),
    }));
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
      // Con '*' la lectura no se rompe si la base todavía no tiene una columna nueva.
      const { data: fila } = await db.from('negocios').select('*')
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!fila) return null;
      const negocio = {
        id: fila.id, nombre: fila.nombre, frase: fila.frase, rubro: fila.rubro, moneda: fila.moneda,
        redes_sociales: fila.redes_sociales, branding_previo: fila.branding_previo,
        ...(fila.nivel_detalle ? { nivel_detalle: fila.nivel_detalle } : {}),
      };
      const { branding_previo: branding, redes_sociales: redes, ...datosDelNegocio } = negocio;
      const logoRuta = (branding as { logo_ruta?: string } | null)?.logo_ruta;
      const { data: productos } = await db.from('productos')
        .select('id, tipo, nombre, precio, estado, es_comercial, marca_modelo, insignia, fotos!fotos_producto_id_fkey(id, ruta, tipo, procedencia, aprobada, created_at)')
        .eq('negocio_id', negocio.id).in('estado', ['activo', 'retirado']).order('orden');
      const galerias = await galeriasDe((productos ?? []).map((p) => p.id as string));
      const conFotos = await Promise.all((productos ?? []).map(async (p) => {
        // La foto de la marca que aprobó el dueño, o la primera que subió él (US-CRE-21).
        const foto = fotoParaDisenar(p.fotos as FotoDelProducto[]);
        return {
          id: p.id, tipo: p.tipo === 'servicio' ? 'servicio' : 'producto', nombre: p.nombre,
          precio: p.precio === null ? null : Number(p.precio), foto_url: foto ? await firmar(foto.ruta) : null,
          es_comercial: Boolean(p.es_comercial), marca_modelo: p.marca_modelo ?? null,
          insignia: p.insignia ?? null,
          retirado: p.estado === 'retirado',
          ...(galerias.has(p.id as string) ? { galeria: galerias.get(p.id as string) } : {}),
        };
      }));
      const sinMarca = ({ retirado: _, ...producto }: (typeof conFotos)[number]) => producto;
      return {
        ...datosDelNegocio,
        redes: RedesSociales.catch({}).parse(redes ?? {}),
        logo_url: logoRuta ? await firmar(logoRuta) : null,
        productos: conFotos.filter((p) => !p.retirado).map(sinMarca),
        retirados: conFotos.filter((p) => p.retirado).map(sinMarca),
      } as NegocioGuardado;
    },
    async costos(negocioId) {
      // RLS: el dueño solo lee los costos de su negocio.
      const { data, error } = await db.from('costos_api')
        .select('agente, servicio, tipo, modelo, costo_usd, gratuita, created_at')
        .eq('negocio_id', negocioId)
        .order('created_at', { ascending: false })
        .limit(5000);
      if (error) throw new Error('No pudimos leer los costos. Intenta de nuevo.');
      return (data ?? []).map((c) => ({ ...c, costo_usd: c.costo_usd === null ? null : Number(c.costo_usd) })) as CostoDeLlamada[];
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
        nivel_detalle: datos.nivel_detalle,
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
          es_comercial: p.es_comercial, marca_modelo: p.marca_modelo ?? null, enlace_oficial: p.enlace_oficial ?? null,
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
    async subirLogo(negocioId, logo) {
      // Un nombre nuevo cada vez: el almacenamiento deja subir, no reemplazar.
      const ruta = `${negocioId}/branding/logo-${crypto.randomUUID()}.${extension(logo.name)}`;
      const subida = await db.storage.from(BUCKET).upload(ruta, logo, { contentType: logo.type || undefined });
      if (subida.error) throw subida.error;
      const { data: negocio, error } = await db.from('negocios').select('branding_previo').eq('id', negocioId).single();
      if (error) throw error;
      const { error: e2 } = await db.from('negocios').update({
        branding_previo: { colores: [], tipografias: [], ...(negocio.branding_previo ?? {}), logo_ruta: ruta },
      }).eq('id', negocioId);
      if (e2) throw e2;
      return firmar(ruta);
    },
    async cambiarEstadoDeProducto(negocioId, productoId, estado) {
      const { error } = await db.from('productos').update({ estado }).eq('id', productoId).eq('negocio_id', negocioId);
      if (error) throw new Error(estado === 'retirado' ? 'No pudimos quitar el producto. Intenta de nuevo.' : 'No pudimos volver a agregar el producto. Intenta de nuevo.');
    },
    async agregarProducto(negocioId, nuevo) {
      const datos = leerProductoNuevo(nuevo);
      const guardado = await guardarProductoNuevo(negocioId, nuevo, datos, await siguienteOrden(negocioId));
      await avisarProductoAgregado(negocioId, guardado.id, nuevo.categoria_id ?? null);
      for (const refrescar of refrescos) refrescar();
      return guardado;
    },
    async agregarProductos(negocioId, nuevos) {
      // Primero se revisan todos: uno con datos que no sirven no se guarda, los demás sí.
      const lecturas = nuevos.map((nuevo) => {
        try {
          return { datos: leerProductoNuevo(nuevo) };
        } catch (e) {
          return { error: (e as Error).message };
        }
      });
      const desde = await siguienteOrden(negocioId);
      // Los productos y sus fotos se guardan a la vez, cada uno con su lugar al final del catálogo.
      const guardados = await Promise.all(nuevos.map(async (nuevo, i) => {
        const lectura = lecturas[i]!;
        if (!lectura.datos) return { error: lectura.error ?? 'Revisa los datos del producto.' };
        try {
          return { producto: await guardarProductoNuevo(negocioId, nuevo, lectura.datos, desde + i) };
        } catch (e) {
          return { error: (e as Error).message };
        }
      }));
      // Al coordinador, de uno en uno: dos avisos a la vez chocan en el avance del equipo.
      const resultados: ResultadoDelLote[] = [];
      for (const [i, guardado] of guardados.entries()) {
        const nombre = nuevos[i]!.nombre.trim();
        if (!guardado.producto) {
          resultados.push({ nombre, error: guardado.error });
          continue;
        }
        try {
          await avisarProductoAgregado(negocioId, guardado.producto.id, nuevos[i]!.categoria_id ?? null);
          resultados.push({ nombre, producto: guardado.producto });
        } catch (e) {
          resultados.push({ nombre, error: (e as Error).message });
        }
      }
      for (const refrescar of refrescos) refrescar();
      return resultados;
    },
    async ordenarProductos(negocioId, productoIds) {
      const resultados = await Promise.all(productoIds.map((id, orden) =>
        db.from('productos').update({ orden }).eq('id', id).eq('negocio_id', negocioId)));
      if (resultados.some((r) => r.error)) throw new Error('No pudimos guardar el orden. Intenta de nuevo.');
    },
    async editarEtiqueta(negocioId, productoId, etiqueta) {
      const insignia = etiqueta.insignia?.trim().slice(0, LARGO_DE_INSIGNIA) || null;
      const { error } = await db.from('productos').update({ precio: etiqueta.precio, insignia }).eq('id', productoId).eq('negocio_id', negocioId);
      if (error) throw new Error('No pudimos guardar la etiqueta. Intenta de nuevo.');
    },
    async guardarRedes(negocioId, redes) {
      const limpias = RedesSociales.parse(redes);
      const { error } = await db.from('negocios').update({ redes_sociales: limpias }).eq('id', negocioId);
      if (error) throw error;
      return limpias;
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
    async crearSeccion(negocioId, nombre) {
      const limpio = nombreDeSeccion(nombre);
      const { data: actuales, error } = await db.from('categorias').select('id, nombre, orden, padre_id').eq('negocio_id', negocioId);
      if (error) throw new Error('No pudimos leer tus secciones. Intenta de nuevo.');
      const igual = (actuales ?? []).find((c) => !c.padre_id && c.nombre.trim().toLowerCase() === limpio.toLowerCase());
      if (igual) return igual as CategoriaGuardada;
      const orden = Math.max(-1, ...(actuales ?? []).filter((c) => !c.padre_id).map((c) => Number(c.orden))) + 1;
      const { data: nueva, error: alCrear } = await db.from('categorias')
        .insert({ negocio_id: negocioId, nombre: limpio, orden, padre_id: null })
        .select('id, nombre, orden, padre_id').single();
      if (alCrear || !nueva) throw new Error('No pudimos crear la sección. Intenta de nuevo.');
      return nueva as CategoriaGuardada;
    },
    async decidirImagenEncontrada(negocioId, imagenId, decision) {
      await coordinador({ accion: 'decidir_imagen', negocio_id: negocioId, imagen_id: imagenId, decision });
      for (const refrescar of refrescos) refrescar();
    },
    async fichasRevisadas(negocioId) {
      await coordinador({ accion: 'fichas_revisadas', negocio_id: negocioId });
    },
    async decidirPieza(negocioId, piezaId, decision, comentario) {
      await coordinador({ accion: 'decidir_pieza', negocio_id: negocioId, pieza_id: piezaId, decision, ...(comentario ? { comentario } : {}) });
      for (const refrescar of refrescos) refrescar();
    },
    async guardarRecorte(negocioId, piezaId, cambio) {
      const { data: fila, error } = await db.from('piezas').select('id, producto_id, composicion')
        .eq('id', piezaId).eq('negocio_id', negocioId).maybeSingle();
      if (error || !fila) throw new Error('No encontramos esa imagen. Recarga la página e intenta de nuevo.');
      const actual = Composicion.parse(fila.composicion);
      let composicion: Composicion;
      if (!cambio) {
        const { recorte: _quitado, ...resto } = actual;
        composicion = resto;
      } else if (cambio.restaurar) {
        // Solo un recorte de este mismo producto, guardado en la carpeta del negocio.
        const recorte = Recorte.safeParse(cambio.restaurar);
        if (!recorte.success || !recorte.data.ruta.startsWith(`${negocioId}/${fila.producto_id}/recorte-`)) {
          throw new Error('No pudimos volver a ese recorte. Recarga la página e intenta de nuevo.');
        }
        composicion = { ...actual, recorte: recorte.data };
      } else {
        let ruta = actual.recorte?.ruta;
        let metodo = actual.recorte?.metodo ?? 'modelo';
        if (cambio.png) {
          ruta = `${negocioId}/${fila.producto_id}/recorte-${crypto.randomUUID()}.png`;
          const subida = await db.storage.from(BUCKET).upload(ruta, cambio.png, { contentType: 'image/png' });
          if (subida.error) throw new Error('No pudimos subir el recorte. Revisa tu conexión e intenta de nuevo.');
          metodo = cambio.metodo ?? 'modelo';
        }
        if (!ruta) throw new Error('Primero recorta la foto del producto.');
        const posicion = posicionAGuardar(cambio.posicion ?? (cambio.png ? undefined : actual.recorte?.posicion));
        composicion = { ...actual, recorte: { ruta, fondo: cambio.fondo, metodo, ...(posicion ? { posicion } : {}) } };
      }
      const { error: e2 } = await db.from('piezas').update({ composicion }).eq('id', piezaId);
      if (e2) throw new Error('No pudimos guardar el fondo. Intenta de nuevo.');
      for (const refrescar of refrescos) refrescar();
    },
    async aprobarTodasLasPiezas(negocioId) {
      await coordinador({ accion: 'aprobar_todas', negocio_id: negocioId });
      for (const refrescar of refrescos) refrescar();
    },
    async imagenesRevisadas(negocioId) {
      await coordinador({ accion: 'imagenes_revisadas', negocio_id: negocioId });
    },
    async calificaciones(negocioId) {
      // RLS: el dueño solo lee las notas de su negocio.
      const { data, error } = await db.from('calificaciones_de_pieza')
        .select('producto_id, formato, estructura, puntaje')
        .eq('negocio_id', negocioId)
        .limit(5000);
      if (error) throw new Error('No pudimos leer tus calificaciones.');
      return (data ?? []) as CalificacionDePieza[];
    },
    async calificarPieza(negocioId, c) {
      const { error } = await db.from('calificaciones_de_pieza').upsert(
        { negocio_id: negocioId, producto_id: c.producto_id, formato: c.formato, estructura: c.estructura, puntaje: c.puntaje },
        { onConflict: 'negocio_id,pieza,formato,estructura' },
      );
      if (error) throw new Error('No pudimos guardar tu calificación. Intenta de nuevo.');
    },
    async estructurasDelRubro(negocioId) {
      // Solo promedios: la función deja fuera las notas propias y los grupos con menos de 3 negocios.
      const { data, error } = await db.rpc('estructuras_del_rubro', { p_negocio: negocioId });
      if (error) return [];
      return ((data ?? []) as EstructuraDelRubro[]).map((r) => ({ ...r, promedio: Number(r.promedio), votos: Number(r.votos) }));
    },
    async registrarExportacion(negocioId, tipo, archivo) {
      return coordinador<{ marca_version: number }>({ accion: 'registrar_exportacion', negocio_id: negocioId, tipo, archivo });
    },
    async reanudar(negocioId) {
      await coordinador({ accion: 'reanudar', negocio_id: negocioId });
    },
    async modelosDisponibles() {
      try {
        const { disponibles } = await escenasFn<{ disponibles: DisponibilidadDeNiveles }>({ accion: 'modelos' });
        return disponibles ?? null;
      } catch {
        return null;
      }
    },
    async entenderEncargo(texto, fotos) {
      try {
        const body = { modo: 'encargo', texto, fotos: fotos.map((f) => f.name.slice(0, 200)), miniaturas: await miniaturas(fotos) };
        const { data, error } = await db.functions.invoke('crearticulo-jefe', { body });
        if (error) throw error;
        return { resultado: EncargoEntendido.parse((data as { encargo: unknown }).encargo), conModelo: true };
      } catch (e) {
        console.warn('El Jefe usa sus reglas', e);
        return encargoConReglas(texto, fotos);
      }
    },
    async entenderCambio(negocioId, texto, contexto) {
      try {
        const { data, error } = await db.functions.invoke('crearticulo-jefe', { body: { modo: 'cambio', negocio_id: negocioId, texto, contexto } });
        if (error) throw error;
        return { resultado: CambioEntendido.parse((data as { cambio: unknown }).cambio), conModelo: true };
      } catch (e) {
        console.warn('El Jefe usa sus reglas', e);
        return cambioConReglas(texto, contexto);
      }
    },
    async leerReferencia(negocioId, imagen) {
      const { data, error } = await db.functions.invoke('crearticulo-referencia', { body: { negocio_id: negocioId, imagen } });
      if (error) {
        const contexto = (error as { context?: Response }).context;
        const detalle = contexto ? await contexto.json().catch(() => null) as { error?: string } | null : null;
        throw new Error(detalle?.error ?? 'No pudimos leer la imagen de referencia. Intenta de nuevo.');
      }
      return RecetaDeFlyer.parse((data as { receta: unknown }).receta);
    },
    async guardarMaqueta(negocioId, receta) {
      const { error } = await db.from('maquetas_de_flyer').upsert({ negocio_id: negocioId, receta }, { onConflict: 'negocio_id,firma', ignoreDuplicates: false });
      if (error) throw new Error('No pudimos guardar la maqueta.');
    },
    async maquetasDelRubro(negocioId) {
      const { data, error } = await db.rpc('maquetas_del_rubro', { p_negocio: negocioId });
      if (error) return [];
      return ((data ?? []) as { receta: unknown; negocios: number }[]).flatMap((m) => {
        const receta = InspiracionWeb.shape.receta.safeParse(m.receta);
        return receta.success ? [{ receta: receta.data, negocios: Number(m.negocios) }] : [];
      });
    },
    async inspiracionDeInternet(negocioId, buscar) {
      const { data, error } = await db.functions.invoke('crearticulo-inspiracion', { body: { negocio_id: negocioId, buscar } });
      if (error) {
        const contexto = (error as { context?: Response }).context;
        const detalle = contexto ? await contexto.json().catch(() => null) as { error?: string } | null : null;
        throw new Error(detalle?.error ?? 'No pudimos buscar flyers en internet. Intenta de nuevo.');
      }
      const r = data as Partial<RespuestaDeInspiracion>;
      return { inspiraciones: leerInspiraciones(r.inspiraciones), guardadas: Boolean(r.guardadas), costo_usd: Number(r.costo_usd ?? 0), restantes: Number(r.restantes ?? 0) };
    },
    async generarEscena(negocioId, productoId, idea, nivel, formato, estiloCreativo) {
      try {
        if (nivel) {
          // Queda como el último usado; la función también lo recibe en el pedido.
          const { error } = await db.from('negocios').update({ nivel_detalle: nivel }).eq('id', negocioId);
          if (error) throw new Error('No pudimos guardar el nivel de detalle. Intenta de nuevo.');
        }
        await escenasFn({ accion: 'generar', negocio_id: negocioId, producto_id: productoId, ...(idea?.trim() ? { idea: idea.trim() } : {}), ...(nivel ? { nivel } : {}), ...(formato ? { formato } : {}), ...(estiloCreativo ? { estilo_creativo: estiloCreativo } : {}) });
      } finally {
        // La escena lista o fallida se ve al volver a leer.
        for (const refrescar of refrescos) refrescar();
      }
    },
    async usarEscena(negocioId, piezaId, escenaId) {
      const { data: fila, error } = await db.from('piezas').select('composicion, producto_id').eq('id', piezaId).eq('negocio_id', negocioId).single();
      if (error || !fila) throw new Error('No encontramos esa imagen. Recarga la página e intenta de nuevo.');
      const actual = Composicion.parse(fila.composicion);
      let composicion: Composicion;
      if (escenaId === null) {
        const { escena: _quitada, ...resto } = actual;
        composicion = resto;
      } else {
        const { data: escena } = await db.from('escenas').select('id, ruta, estado, producto_id').eq('id', escenaId).maybeSingle();
        if (!escena || escena.estado !== 'lista' || !escena.ruta || escena.producto_id !== fila.producto_id) {
          throw new Error('Esa escena no está lista para usarse.');
        }
        composicion = { ...actual, escena: { id: escena.id, ruta: escena.ruta } };
      }
      const { error: e2 } = await db.from('piezas').update({ composicion }).eq('id', piezaId);
      if (e2) throw new Error('No pudimos guardar la imagen elegida. Intenta de nuevo.');
      for (const refrescar of refrescos) refrescar();
    },
    async buscarFotos(negocioId, productoId, consulta) {
      const respuesta = await fotosFn<ResultadoDeBusquedaDeFotos>({
        accion: 'buscar', negocio_id: negocioId, producto_id: productoId, ...(consulta?.trim() ? { consulta: consulta.trim() } : {}),
      });
      for (const refrescar of refrescos) refrescar();
      return respuesta;
    },
    async buscarFotosParaNuevo(negocioId, busqueda) {
      const respuesta = await fotosFn<ResultadoDeFotosParaNuevo>({
        accion: 'buscar_para_nuevo', negocio_id: negocioId, nombre: busqueda.nombre.trim(),
        ...(busqueda.notas?.trim() ? { notas: busqueda.notas.trim() } : {}),
        ...(busqueda.consulta?.trim() ? { consulta: busqueda.consulta.trim() } : {}),
      });
      return { fotos: respuesta.fotos ?? [], consulta: respuesta.consulta ?? busqueda.nombre, restantes: Number(respuesta.restantes ?? 0) };
    },
    async elegirFotoDeInternet(negocioId, productoId, foto) {
      await fotosFn({ accion: 'adoptar_encontrada', negocio_id: negocioId, producto_id: productoId, foto });
      for (const refrescar of refrescos) refrescar();
    },
    async usarEscenaComoFoto(negocioId, escenaId) {
      const { resultado } = await fotosFn<{ resultado: ResultadoDeFoto }>({ accion: 'usar_escena', negocio_id: negocioId, escena_id: escenaId });
      for (const refrescar of refrescos) refrescar();
      return resultado;
    },
    async usarFotoEncontrada(negocioId, imagenId) {
      const { resultado } = await fotosFn<{ resultado: ResultadoDeFoto }>({ accion: 'usar', negocio_id: negocioId, imagen_id: imagenId });
      for (const refrescar of refrescos) refrescar();
      return resultado;
    },
    async subirFotoDeProducto(negocioId, productoId, archivo) {
      const problema = problemaDeFotoSubida(archivo);
      if (problema) throw new Error(problema);
      const ruta = `${negocioId}/${productoId}/${crypto.randomUUID()}.${extension(archivo.name)}`;
      const subida = await db.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type || undefined });
      if (subida.error) throw new Error('No pudimos subir la foto. Intenta de nuevo.');
      const { error } = await db.from('fotos').insert({ producto_id: productoId, tipo: 'original', ruta });
      if (error) throw new Error('No pudimos guardar la foto. Intenta de nuevo.');
      const { resultado } = await fotosFn<{ resultado: ResultadoDeFoto }>({ accion: 'foto_lista', negocio_id: negocioId, producto_id: productoId });
      for (const refrescar of refrescos) refrescar();
      return resultado;
    },
  };
}
