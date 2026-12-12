// Coordinador (US-CRE-12, HU04, HU05, HU06, N1, HU09, HU10, US-CRE-21). Lo llama la web del dueño con su sesión.
// Verifica con RLS que el negocio sea suyo, registra sus decisiones en
// aprobaciones (solo inserción) y mueve la máquina de estados.
import { z } from 'zod';
import {
  categoriaVigente,
  type ClaseDeCorreccion,
  composicionOriginal,
  Composicion,
  correccionesDeDecision,
  DECISIONES_DE_IMAGEN_ENCONTRADA,
  descargarImagen,
  describirErrores,
  edicionManualDisponible,
  edicionOfrecidaTrasRechazos,
  ErrorDeTransicion,
  FichaContenido,
  fichasEditables,
  imagenesEncontradasEditables,
  piezasPorDecidir,
  piezasVigentes,
  PropuestaMarca,
  PRODUCTOS_MAXIMOS,
  puedeAgregarProductos,
  puedeExportar,
  TIPOS_DE_EXPORTACION,
  transicion,
  versionSiguiente,
} from '@crearticulo/agents';
import { aplicarEvento, reanudarPasos, ultimaEjecucion } from '../_shared/coordinacion.ts';
import { supabaseDelUsuario, supabaseServicio } from '../_shared/clientes.ts';
import { CORS, error, json } from '../_shared/http.ts';

const Pedido = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('iniciar'), negocio_id: z.string().uuid() }),
  z.object({ accion: z.literal('aprobar_marca'), negocio_id: z.string().uuid(), marca_id: z.string().uuid() }),
  z.object({
    accion: z.literal('rechazar_marca'),
    negocio_id: z.string().uuid(),
    marca_id: z.string().uuid(),
    comentario: z.string().trim().min(1, 'Cuéntanos qué cambiar'),
  }),
  z.object({ accion: z.literal('pedir_otra_propuesta'), negocio_id: z.string().uuid() }),
  z.object({ accion: z.literal('marca_manual'), negocio_id: z.string().uuid(), marca: PropuestaMarca }),
  z.object({ accion: z.literal('cancelar'), negocio_id: z.string().uuid() }),
  // Iteración 2: fichas y secciones.
  z.object({ accion: z.literal('editar_ficha'), negocio_id: z.string().uuid(), producto_id: z.string().uuid(), ficha: FichaContenido }),
  z.object({ accion: z.literal('mover_producto'), negocio_id: z.string().uuid(), producto_id: z.string().uuid(), categoria_id: z.string().uuid() }),
  z.object({ accion: z.literal('fichas_revisadas'), negocio_id: z.string().uuid() }),
  /** El dueño registró un producto nuevo (ya guardado con sus fotos): sigue el camino de los demás. */
  z.object({
    accion: z.literal('agregar_producto'),
    negocio_id: z.string().uuid(),
    producto_id: z.string().uuid(),
    categoria_id: z.string().uuid().nullable().optional(),
  }),
  // US-CRE-21: el dueño decide si usa una foto de la marca encontrada en internet.
  z.object({
    accion: z.literal('decidir_imagen'),
    negocio_id: z.string().uuid(),
    imagen_id: z.string().uuid(),
    decision: z.enum(DECISIONES_DE_IMAGEN_ENCONTRADA),
  }),
  // Iteración 3: el dueño revisa las imágenes (HU09).
  z.object({
    accion: z.literal('decidir_pieza'),
    negocio_id: z.string().uuid(),
    pieza_id: z.string().uuid(),
    decision: z.enum(['aprobar', 'usar_original', 'pedir_otra']),
    comentario: z.string().trim().max(500).optional(),
  }),
  z.object({ accion: z.literal('aprobar_todas'), negocio_id: z.string().uuid() }),
  z.object({ accion: z.literal('imagenes_revisadas'), negocio_id: z.string().uuid() }),
  // Iteración 4: cada descarga queda registrada con la versión de marca (HU10).
  z.object({
    accion: z.literal('registrar_exportacion'),
    negocio_id: z.string().uuid(),
    tipo: z.enum(TIPOS_DE_EXPORTACION),
    archivo: z.string().trim().min(1).max(120),
  }),
  // Intenta de nuevo lo que falló, sin empezar desde cero.
  z.object({ accion: z.literal('reintentar'), negocio_id: z.string().uuid() }),
  // Vuelve a lanzar los pasos que quedaron en cola.
  z.object({ accion: z.literal('reanudar'), negocio_id: z.string().uuid() }),
]);

/** Guarda una versión nueva de la ficha, hecha por el dueño, y registra la decisión con su sesión. */
async function nuevaVersionDeFicha(
  db: ReturnType<typeof supabaseServicio>,
  usuario: ReturnType<typeof supabaseDelUsuario>,
  negocioId: string,
  productoId: string,
  cambios: { contenido?: FichaContenido; categoria_id?: string },
  comentario: string | null,
): Promise<Response> {
  const ejecucion = await ultimaEjecucion(db, negocioId);
  if (!fichasEditables(ejecucion)) return error('Las fichas se pueden editar cuando el Redactor ya las escribió', 409);
  const { data: producto } = await db.from('productos').select('id')
    .eq('id', productoId).eq('negocio_id', negocioId).maybeSingle();
  if (!producto) return error('No encontré ese producto', 404);
  const { data: anterior } = await db.from('fichas').select('*')
    .eq('producto_id', productoId).order('version', { ascending: false }).limit(1).maybeSingle();
  if (!anterior) return error('Ese producto todavía no tiene ficha', 409);

  const contenido = cambios.contenido ?? {
    nombre: anterior.nombre, descripcion: anterior.descripcion,
    caracteristicas: anterior.caracteristicas, no_confirmados: anterior.no_confirmados,
  };
  const { data: nueva, error: e1 } = await db.from('fichas').insert({
    producto_id: productoId,
    version: anterior.version + 1,
    categoria_id: cambios.categoria_id ?? anterior.categoria_id,
    origen: 'manual',
    ...contenido,
  }).select('*').single();
  if (e1) throw e1;
  const { error: e2 } = await usuario.from('aprobaciones').insert({
    negocio_id: negocioId, entidad: 'ficha', entidad_id: nueva.id, decision: 'editada', comentario,
  });
  if (e2) throw e2;
  return json({ ficha: nueva });
}

/** Un producto que el dueño registró después: el Redactor escribe su ficha y sigue el camino de los demás. */
async function agregarProducto(
  db: ReturnType<typeof supabaseServicio>,
  negocioId: string,
  productoId: string,
  categoriaId: string | null,
): Promise<Response> {
  const ejecucion = await ultimaEjecucion(db, negocioId);
  if (!puedeAgregarProductos(ejecucion)) {
    return error(ejecucion?.etapa === 'exportacion'
      ? 'Tu catálogo se está armando. Agrega el producto cuando termine.'
      : 'Todavía no se pueden agregar productos al catálogo', 409);
  }
  const { data: producto, error: e1 } = await db.from('productos').select('id, estado')
    .eq('id', productoId).eq('negocio_id', negocioId).maybeSingle();
  if (e1) throw e1;
  if (!producto || producto.estado !== 'activo') return error('No encontré ese producto', 404);
  const { count: activos, error: e2 } = await db.from('productos').select('id', { count: 'exact', head: true })
    .eq('negocio_id', negocioId).eq('estado', 'activo');
  if (e2) throw e2;
  if ((activos ?? 0) > PRODUCTOS_MAXIMOS) return error(`Por ahora el catálogo admite hasta ${PRODUCTOS_MAXIMOS} productos o servicios`, 409);
  const { count: fichas, error: e3 } = await db.from('fichas').select('id', { count: 'exact', head: true }).eq('producto_id', productoId);
  if (e3) throw e3;
  if ((fichas ?? 0) > 0) return error('Ese producto ya tiene ficha', 409);
  // Si ya hay un paso del Redactor para este producto, no se encola otro.
  const { count: enCurso, error: e4 } = await db.from('pasos_agente').select('id', { count: 'exact', head: true })
    .eq('ejecucion_id', ejecucion!.id).eq('agente', 'redactor').eq('producto_id', productoId).neq('estado', 'listo');
  if (e4) throw e4;
  if ((enCurso ?? 0) > 0) return json({ estado: ejecucion, ya_en_curso: true });
  if (categoriaId) {
    const { data: categoria } = await db.from('categorias').select('id')
      .eq('id', categoriaId).eq('negocio_id', negocioId).maybeSingle();
    if (!categoria) return error('No encontré esa sección', 404);
  }
  return json({
    estado: await aplicarEvento(db, negocioId, { tipo: 'producto_agregado', producto_id: productoId, categoria_id: categoriaId }),
  });
}

interface FilaPieza {
  id: string;
  producto_id: string | null;
  plantilla_id: string;
  foto_id: string | null;
  marca_id: string | null;
  composicion: unknown;
  aprobada: boolean | null;
  created_at: string;
}

/** Las piezas vigentes del negocio: la última de cada producto. */
async function piezasDelNegocio(db: ReturnType<typeof supabaseServicio>, negocioId: string): Promise<FilaPieza[]> {
  const { data, error: e } = await db.from('piezas')
    .select('id, producto_id, plantilla_id, foto_id, marca_id, composicion, aprobada, created_at')
    .eq('negocio_id', negocioId);
  if (e) throw e;
  return piezasVigentes((data ?? []) as FilaPieza[]);
}

/**
 * Pasos que todavía se están haciendo en la revisión: una pieza que el dueño
 * pidió rehacer, o la ficha y la pieza de un producto que agregó.
 */
async function piezasRehaciendose(db: ReturnType<typeof supabaseServicio>, ejecucionId: string): Promise<number> {
  const { count, error: e } = await db.from('pasos_agente').select('id', { count: 'exact', head: true })
    .eq('ejecucion_id', ejecucionId).in('agente', ['disenador', 'redactor']).in('estado', ['en_cola', 'trabajando']);
  if (e) throw e;
  return count ?? 0;
}

/**
 * Guarda lo que el dueño decidió sobre una o varias piezas, con la sección y
 * el tipo de cada producto, para que el Diseñador lo use como preferencia en
 * las siguientes imágenes del mismo tipo. Si no se puede guardar, la decisión
 * del dueño sigue valiendo: solo se pierde esa preferencia.
 */
async function guardarCorrecciones(
  db: ReturnType<typeof supabaseServicio>,
  negocioId: string,
  piezas: FilaPieza[],
  clase: ClaseDeCorreccion,
  opciones: { comentario?: string; enBloque?: boolean } = {},
): Promise<void> {
  try {
    const ids = [...new Set(piezas.map((p) => p.producto_id).filter((id): id is string => !!id))];
    if (ids.length === 0) return;
    const [{ data: productos, error: e1 }, { data: fichas, error: e2 }] = await Promise.all([
      db.from('productos').select('id, tipo').in('id', ids),
      db.from('fichas').select('producto_id, version, categoria_id').in('producto_id', ids),
    ]);
    if (e1 || e2) throw e1 ?? e2;
    const categorias = categoriaVigente(fichas ?? []);
    const filas = correccionesDeDecision(
      piezas,
      (productos ?? []).map((p) => ({ ...p, categoria_id: categorias.get(p.id) ?? null })),
      clase,
      opciones,
    );
    if (filas.length === 0) return;
    const { error: e3 } = await db.from('correcciones_imagen')
      .insert(filas.map((fila) => ({ negocio_id: negocioId, ...fila })));
    if (e3) throw e3;
  } catch (e) {
    console.error('No se pudo guardar la corrección de imagen', e);
  }
}

/** HU09: aprobar, volver a la foto original o pedir otra pieza para un producto. */
async function decidirPieza(
  db: ReturnType<typeof supabaseServicio>,
  usuario: ReturnType<typeof supabaseDelUsuario>,
  negocioId: string,
  pedido: { pieza_id: string; decision: 'aprobar' | 'usar_original' | 'pedir_otra'; comentario?: string },
): Promise<Response> {
  const ejecucion = await ultimaEjecucion(db, negocioId);
  if (!ejecucion || ejecucion.etapa !== 'revision_imagenes') {
    return error('Las imágenes se revisan cuando el Diseñador terminó', 409);
  }
  const vigentes = await piezasDelNegocio(db, negocioId);
  const pieza = vigentes.find((p) => p.id === pedido.pieza_id);
  if (!pieza) return error('Esa imagen ya fue reemplazada por una más nueva', 409);

  if (pedido.decision === 'aprobar') {
    const { error: e1 } = await db.from('piezas').update({ aprobada: true }).eq('id', pieza.id);
    if (e1) throw e1;
    const { error: e2 } = await usuario.from('aprobaciones').insert({
      negocio_id: negocioId, entidad: 'pieza', entidad_id: pieza.id, decision: 'aprobada',
    });
    if (e2) throw e2;
    await guardarCorrecciones(db, negocioId, [pieza], 'aprobada');
    return json({ pieza_id: pieza.id, aprobada: true });
  }

  if (pedido.decision === 'usar_original') {
    const actual = Composicion.safeParse(pieza.composicion);
    if (!pieza.foto_id || (actual.success && actual.data.origen === 'sin_foto')) {
      return error('Este producto no tiene foto original', 409);
    }
    const { data: nueva, error: e1 } = await db.from('piezas').insert({
      negocio_id: negocioId, producto_id: pieza.producto_id, plantilla_id: pieza.plantilla_id,
      foto_id: pieza.foto_id, marca_id: pieza.marca_id, composicion: composicionOriginal('original'), aprobada: true,
    }).select('id').single();
    if (e1) throw e1;
    const { error: e2 } = await usuario.from('aprobaciones').insert({
      negocio_id: negocioId, entidad: 'pieza', entidad_id: nueva.id, decision: 'restaurada',
    });
    if (e2) throw e2;
    await guardarCorrecciones(db, negocioId, [pieza], 'original');
    return json({ pieza_id: nueva.id, aprobada: true });
  }

  const comentario = pedido.comentario?.trim() ?? '';
  if (!comentario) return error('Cuéntanos qué cambiar en esta imagen', 400);
  if (!pieza.producto_id) return error('Esta imagen no es de un producto', 409);
  const evento = { tipo: 'pieza_rehacer' as const, producto_id: pieza.producto_id, comentario };
  transicion(ejecucion, evento);
  const { error: e1 } = await usuario.from('aprobaciones').insert({
    negocio_id: negocioId, entidad: 'pieza', entidad_id: pieza.id, decision: 'rechazada', comentario,
  });
  if (e1) throw e1;
  const { error: e2 } = await db.from('piezas').update({ aprobada: false }).eq('id', pieza.id);
  if (e2) throw e2;
  // Antes de encolar al Diseñador, para que ya cuente con este comentario.
  await guardarCorrecciones(db, negocioId, [pieza], 'otra', { comentario });
  return json({ estado: await aplicarEvento(db, negocioId, evento), rehaciendo: pieza.producto_id });
}

const BUCKET = 'crearticulo-fotos';

/**
 * US-CRE-21: usar o descartar una foto que encontró el Buscador. Al usarla,
 * se copia al bucket como foto ilustrativa del producto (así el catálogo no
 * depende del sitio de la marca) y queda enlazada a su fuente. Solo una foto
 * de la marca queda en uso por producto.
 */
async function decidirImagen(
  db: ReturnType<typeof supabaseServicio>,
  usuario: ReturnType<typeof supabaseDelUsuario>,
  negocioId: string,
  pedido: { imagen_id: string; decision: 'usar' | 'descartar' },
): Promise<Response> {
  if (!imagenesEncontradasEditables(await ultimaEjecucion(db, negocioId))) {
    return error('Las fotos encontradas se deciden antes de preparar las imágenes del catálogo', 409);
  }
  const { data: imagen, error: e0 } = await db.from('imagenes_encontradas')
    .select('id, producto_id, imagen_url, estado, foto_id')
    .eq('id', pedido.imagen_id).eq('negocio_id', negocioId).maybeSingle();
  if (e0) throw e0;
  if (!imagen) return error('No encontré esa foto', 404);

  if (pedido.decision === 'descartar') {
    const { error: e1 } = await db.from('imagenes_encontradas').update({ estado: 'descartada' }).eq('id', imagen.id);
    if (e1) throw e1;
    if (imagen.foto_id) await db.from('fotos').update({ aprobada: false }).eq('id', imagen.foto_id);
    const { error: e2 } = await usuario.from('aprobaciones').insert({
      negocio_id: negocioId, entidad: 'imagen_encontrada', entidad_id: imagen.id, decision: 'rechazada',
    });
    if (e2) throw e2;
    return json({ imagen_id: imagen.id, estado: 'descartada' });
  }

  if (imagen.estado === 'aprobada') return json({ imagen_id: imagen.id, estado: 'aprobada', foto_id: imagen.foto_id });
  let descarga: Awaited<ReturnType<typeof descargarImagen>>;
  try {
    descarga = await descargarImagen(imagen.imagen_url);
  } catch (e) {
    return error(`No pudimos traer esa foto (${(e as Error).message}). Prueba con otra.`, 422);
  }
  const ruta = `${negocioId}/${imagen.producto_id}/internet-${crypto.randomUUID()}.${descarga.extension}`;
  const subida = await db.storage.from(BUCKET).upload(ruta, descarga.bytes, { contentType: descarga.mime });
  if (subida.error) throw subida.error;
  const { data: foto, error: e1 } = await db.from('fotos').insert({
    producto_id: imagen.producto_id, tipo: 'ilustrativa', ruta, procedencia: 'internet', aprobada: true,
  }).select('id').single();
  if (e1) throw e1;

  // La foto de la marca que estaba en uso para este producto vuelve a quedar como propuesta.
  const { data: anteriores, error: e2 } = await db.from('imagenes_encontradas')
    .update({ estado: 'propuesta' })
    .eq('producto_id', imagen.producto_id).eq('estado', 'aprobada').neq('id', imagen.id)
    .select('foto_id');
  if (e2) throw e2;
  const fotosAnteriores = (anteriores ?? []).map((a) => a.foto_id).filter((id): id is string => Boolean(id));
  if (fotosAnteriores.length > 0) await db.from('fotos').update({ aprobada: false }).in('id', fotosAnteriores);

  const { error: e3 } = await db.from('imagenes_encontradas').update({ estado: 'aprobada', foto_id: foto.id }).eq('id', imagen.id);
  if (e3) throw e3;
  const { error: e4 } = await usuario.from('aprobaciones').insert({
    negocio_id: negocioId, entidad: 'imagen_encontrada', entidad_id: imagen.id, decision: 'aprobada',
  });
  if (e4) throw e4;
  return json({ imagen_id: imagen.id, estado: 'aprobada', foto_id: foto.id });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error('Método no permitido', 405);

  const lectura = Pedido.safeParse(await req.json().catch(() => null));
  if (!lectura.success) return error('Pedido no válido', 400, describirErrores(lectura.error));
  const pedido = lectura.data;

  const usuario = supabaseDelUsuario(req);
  const { data: negocio } = await usuario.from('negocios').select('id, dueno_id').eq('id', pedido.negocio_id).maybeSingle();
  const { data: sesion } = await usuario.auth.getUser();
  if (!negocio || !sesion.user || negocio.dueno_id !== sesion.user.id) {
    return error('Este negocio no es tuyo', 403);
  }

  const db = supabaseServicio();
  try {
    switch (pedido.accion) {
      case 'iniciar':
        return json({ estado: await aplicarEvento(db, negocio.id, { tipo: 'iniciar' }) });

      case 'aprobar_marca':
      case 'rechazar_marca': {
        const { data: marca } = await db.from('marcas').select('id, estado')
          .eq('id', pedido.marca_id).eq('negocio_id', negocio.id).maybeSingle();
        if (!marca) return error('No encontré esa marca', 404);
        if (marca.estado !== 'propuesta') return error(`Esa versión ya está ${marca.estado}`, 409);

        const aprobar = pedido.accion === 'aprobar_marca';
        const comentario = aprobar ? null : pedido.comentario;
        const evento = aprobar
          ? { tipo: 'marca_aprobada' as const }
          : { tipo: 'marca_rechazada' as const, comentario: comentario! };
        // Primero se comprueba que la decisión corresponde, sin escribir nada.
        transicion(await ultimaEjecucion(db, negocio.id), evento);

        // La decisión queda registrada con la sesión del dueño: quién y cuándo.
        const { error: e1 } = await usuario.from('aprobaciones').insert({
          negocio_id: negocio.id, entidad: 'marca', entidad_id: marca.id,
          decision: aprobar ? 'aprobada' : 'rechazada', comentario,
        });
        if (e1) throw e1;
        // La marca cambia de estado antes de mover al coordinador: el Taxónomo
        // exige una marca aprobada, y el Estratega lee el comentario del rechazo.
        const { error: e2 } = await db.from('marcas')
          .update({ estado: aprobar ? 'aprobada' : 'rechazada', feedback: comentario })
          .eq('id', marca.id);
        if (e2) throw e2;
        const estado = await aplicarEvento(db, negocio.id, evento);
        return json({ estado, edicion_manual: edicionOfrecidaTrasRechazos(estado) });
      }

      case 'pedir_otra_propuesta': {
        transicion(await ultimaEjecucion(db, negocio.id), { tipo: 'pedir_otra_propuesta' });
        await db.from('marcas').update({ estado: 'rechazada' }).eq('negocio_id', negocio.id).eq('estado', 'propuesta');
        return json({ estado: await aplicarEvento(db, negocio.id, { tipo: 'pedir_otra_propuesta' }) });
      }

      case 'marca_manual': {
        const ejecucion = await ultimaEjecucion(db, negocio.id);
        if (!ejecucion || !edicionManualDisponible(ejecucion)) {
          return error('La marca se ajusta a mano mientras espera tu aprobación', 409);
        }
        transicion(ejecucion, { tipo: 'marca_manual' });
        const { data: marcas } = await db.from('marcas').select('version').eq('negocio_id', negocio.id);
        await db.from('marcas').update({ estado: 'rechazada' }).eq('negocio_id', negocio.id).eq('estado', 'propuesta');
        const { data: nueva, error: e1 } = await db.from('marcas').insert({
          negocio_id: negocio.id, version: versionSiguiente(marcas ?? []), ...pedido.marca,
          estado: 'propuesta', origen: 'manual',
        }).select('id, version').single();
        if (e1) throw e1;
        await usuario.from('aprobaciones').insert({
          negocio_id: negocio.id, entidad: 'marca', entidad_id: nueva.id, decision: 'editada',
        });
        const estado = await aplicarEvento(db, negocio.id, { tipo: 'marca_manual' });
        return json({ estado, marca_id: nueva.id, version: nueva.version });
      }

      case 'cancelar':
        return json({ estado: await aplicarEvento(db, negocio.id, { tipo: 'cancelar' }) });

      case 'editar_ficha':
        return await nuevaVersionDeFicha(db, usuario, negocio.id, pedido.producto_id, { contenido: pedido.ficha }, null);

      case 'mover_producto': {
        const { data: categoria } = await db.from('categorias').select('id, nombre')
          .eq('id', pedido.categoria_id).eq('negocio_id', negocio.id).maybeSingle();
        if (!categoria) return error('No encontré esa sección', 404);
        return await nuevaVersionDeFicha(db, usuario, negocio.id, pedido.producto_id,
          { categoria_id: categoria.id }, `Movido a la sección ${categoria.nombre}`);
      }

      case 'fichas_revisadas':
        return json({ estado: await aplicarEvento(db, negocio.id, { tipo: 'fichas_revisadas' }) });

      case 'agregar_producto':
        return await agregarProducto(db, negocio.id, pedido.producto_id, pedido.categoria_id ?? null);

      case 'decidir_pieza':
        return await decidirPieza(db, usuario, negocio.id, pedido);

      case 'decidir_imagen':
        return await decidirImagen(db, usuario, negocio.id, pedido);

      case 'aprobar_todas': {
        const ejecucion = await ultimaEjecucion(db, negocio.id);
        if (!ejecucion || ejecucion.etapa !== 'revision_imagenes') {
          return error('Las imágenes se revisan cuando el Diseñador terminó', 409);
        }
        const pendientes = (await piezasDelNegocio(db, negocio.id)).filter((p) => p.aprobada === null);
        if (pendientes.length === 0) return json({ aprobadas: 0 });
        const { error: e1 } = await db.from('piezas').update({ aprobada: true }).in('id', pendientes.map((p) => p.id));
        if (e1) throw e1;
        const { error: e2 } = await usuario.from('aprobaciones').insert(pendientes.map((p) => ({
          negocio_id: negocio.id, entidad: 'pieza', entidad_id: p.id, decision: 'aprobada',
        })));
        if (e2) throw e2;
        await guardarCorrecciones(db, negocio.id, pendientes, 'aprobada', { enBloque: true });
        return json({ aprobadas: pendientes.length });
      }

      case 'imagenes_revisadas': {
        const ejecucion = await ultimaEjecucion(db, negocio.id);
        const evento = {
          tipo: 'imagenes_revisadas' as const,
          por_decidir: piezasPorDecidir(await piezasDelNegocio(db, negocio.id)),
          rehaciendo: ejecucion ? await piezasRehaciendose(db, ejecucion.id) : 0,
        };
        return json({ estado: await aplicarEvento(db, negocio.id, evento) });
      }

      case 'registrar_exportacion': {
        if (!puedeExportar(await ultimaEjecucion(db, negocio.id))) {
          return error('El catálogo se descarga cuando esté terminado', 409);
        }
        const { data: marca, error: e1 } = await db.from('marcas').select('id, version')
          .eq('negocio_id', negocio.id).eq('estado', 'aprobada').maybeSingle();
        if (e1) throw e1;
        if (!marca) return error('El catálogo necesita una marca aprobada', 409);
        // El archivo se arma en el navegador del dueño: aquí queda su nombre.
        const { data: exportacion, error: e2 } = await db.from('exportaciones').insert({
          negocio_id: negocio.id, tipo: pedido.tipo, ruta: pedido.archivo, marca_id: marca.id,
        }).select('id').single();
        if (e2) throw e2;
        return json({ exportacion_id: exportacion.id, marca_version: marca.version });
      }

      case 'reintentar':
        return json({ estado: await aplicarEvento(db, negocio.id, { tipo: 'reintentar_fallidos' }) });

      case 'reanudar': {
        const ejecucion = await ultimaEjecucion(db, negocio.id);
        // En la revisión de imágenes la ejecución espera al dueño, pero puede
        // haber piezas que pidió rehacer esperando en cola.
        const puedeTenerCola = ejecucion && (ejecucion.estado === 'activa' || ejecucion.etapa === 'revision_imagenes');
        if (!ejecucion || !puedeTenerCola) return json({ lanzados: 0 });
        return json({ lanzados: await reanudarPasos(db, ejecucion.id) });
      }
    }
  } catch (e) {
    if (e instanceof ErrorDeTransicion) return error(e.message, 409);
    console.error('Coordinador falló', e);
    return error('No se pudo completar el pedido', 500);
  }
});
