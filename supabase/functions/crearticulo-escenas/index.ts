// Escenas con IA. El dueño pide, desde la pantalla de imágenes, una escena de
// un producto: un modelo de imagen de Gemini pone su producto en un ambiente
// de su marca y su rubro, con la foto como referencia. El pedido puede decir
// dónde se va a usar (catálogo, post, post vertical o historia): de ahí salen
// la proporción que se le pide a Gemini y el estilo de la foto, sin que el
// dueño elija nada. Antes de la primera escena, un director de fotografía
// (clave gratuita) mira las fotos de todos los productos y fija un estilo
// fotográfico para el catálogo, que se guarda con la marca y usan todas las
// escenas. La primera escena que el dueño aprobó de otro producto va como
// referencia de estilo, y al final se compara la foto original con la escena
// para avisarle si el producto cambió. Tope de 3 escenas por
// producto (lo cuida también la base). El modelo depende del nivel de detalle
// que el dueño elige al generar (sin dato, el último que usó el negocio). Las
// escenas usan la clave de pago (GEMINI_API_KEY). También responde qué
// modelos de imagen tiene esa clave y si la gratuita tiene el de las fichas.
import {
  aBase64,
  costoDeEscena,
  definirEstiloFotografico,
  estiloFotograficoVigente,
  fotosParaElDirector,
  PESO_MAXIMO_PARA_EL_DIRECTOR,
  primeraEscenaAprobada,
  revisarFidelidad,
  type EstiloFotografico,
  type ImagenParaModelo,
  costoDeImagenGemini,
  disponibilidadDeNiveles,
  fotoParaDisenar,
  generarImagenGemini,
  listarModelosGemini,
  NIVELES,
  NIVELES_DE_DETALLE,
  PedidoDeEscena,
  planDeEscena,
  quedanEscenas,
  TAMANO_MAXIMO_PARA_ANALIZAR,
  tipoDeImagen,
  type NivelDeModelos,
  type NivelDeDetalle,
} from '@crearticulo/agents';
import { supabaseDelUsuario, supabaseServicio } from '../_shared/clientes.ts';
import { anotadorDeCostos, registrarCosto } from '../_shared/costos.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { claveDeImagen, claveDeTexto, clienteModelo, modeloDeEscenas, modeloDeFichas, nivelDe, tamanoDeEscenas } from '../_shared/modelo.ts';

const BUCKET = 'crearticulo-fotos';
const FORMATOS_DE_REFERENCIA = new Set(['image/jpeg', 'image/png', 'image/webp']);

type Db = ReturnType<typeof supabaseServicio>;

/** Baja una imagen del bucket como referencia para Gemini, si es de un formato y un peso que sirven. */
async function bajarImagen(db: Db, ruta: string, mime = tipoDeImagen(ruta)): Promise<ImagenParaModelo | null> {
  if (!FORMATOS_DE_REFERENCIA.has(mime)) return null;
  const { data: archivo, error: e } = await db.storage.from(BUCKET).download(ruta);
  if (e || !archivo || archivo.size > TAMANO_MAXIMO_PARA_ANALIZAR) return null;
  return { mime, base64: aBase64(new Uint8Array(await archivo.arrayBuffer())) };
}

/**
 * El estilo fotográfico del catálogo. Si la marca aprobada ya tiene uno, ese.
 * Si no, el director de fotografía (clave gratuita) mira una foto por producto
 * y lo fija, y queda guardado con la marca para las escenas que siguen. Si
 * algo falla, la escena sigue sin él.
 */
async function estiloDelCatalogo(
  db: Db,
  negocio: { id: string; nombre: string; rubro: string },
  marca: { id: string; estilo: string; paleta: { rol: string; hex: string }[]; estilo_fotografico: unknown },
): Promise<EstiloFotografico | null> {
  try {
    const { data: productos, error: e1 } = await db.from('productos').select('id, nombre')
      .eq('negocio_id', negocio.id).eq('estado', 'activo').order('orden').order('created_at');
    if (e1) throw e1;
    const ids = (productos ?? []).map((p) => p.id as string);
    const { data: fotos, error: e2 } = ids.length
      ? await db.from('fotos').select('producto_id, ruta, tipo, procedencia, aprobada, created_at')
        .in('producto_id', ids).in('tipo', ['original', 'ilustrativa'])
      : { data: [], error: null };
    if (e2) throw e2;
    const candidatas = fotosParaElDirector(fotos ?? [], ids);
    const vigente = estiloFotograficoVigente(marca.estilo_fotografico, candidatas.length);
    if (vigente) return vigente;

    const imagenes: ImagenParaModelo[] = [];
    let peso = 0;
    for (const foto of candidatas) {
      const imagen = await bajarImagen(db, foto.ruta);
      if (!imagen) continue;
      const bytes = Math.ceil(imagen.base64.length * 0.75);
      if (peso + bytes > PESO_MAXIMO_PARA_EL_DIRECTOR) break;
      peso += bytes;
      imagenes.push(imagen);
    }
    const anotar = anotadorDeCostos(db, { negocio_id: negocio.id, agente: 'director_de_fotografia' });
    const { estilo } = await definirEstiloFotografico(clienteModelo('MODELO_MARCA', anotar), {
      negocio: { nombre: negocio.nombre, rubro: negocio.rubro },
      marca: { estilo: marca.estilo, paleta: marca.paleta },
      productos: (productos ?? []).map((p) => p.nombre as string),
      imagenes,
    });
    const guardado = { ...estilo, fotos: candidatas.length, definido_el: new Date().toISOString() };
    const { error: e3 } = await db.from('marcas').update({ estilo_fotografico: guardado }).eq('id', marca.id);
    if (e3) console.error('No se pudo guardar el estilo fotográfico', e3.message);
    return estilo;
  } catch (e) {
    console.error('director de fotografía', (e as Error)?.message ?? e);
    return null;
  }
}

/**
 * La primera escena que el dueño aprobó de otro producto (la usó en una imagen
 * del catálogo o como foto), para mandarla como referencia de estilo.
 */
async function escenaDeReferencia(db: Db, negocioId: string, productoId: string): Promise<({ id: string } & ImagenParaModelo) | null> {
  try {
    const { data: escenas, error: e1 } = await db.from('escenas').select('id, producto_id, ruta, estado, created_at')
      .eq('negocio_id', negocioId).eq('estado', 'lista').neq('producto_id', productoId);
    if (e1) throw e1;
    const rutas = (escenas ?? []).map((e) => e.ruta as string).filter(Boolean);
    if (!rutas.length) return null;
    const [{ data: piezas, error: e2 }, { data: comoFoto, error: e3 }] = await Promise.all([
      db.from('piezas').select('composicion').eq('negocio_id', negocioId).not('composicion->escena', 'is', null),
      db.from('fotos').select('ruta').eq('procedencia', 'ia').eq('aprobada', true).in('ruta', rutas),
    ]);
    if (e2 || e3) throw e2 ?? e3;
    const usadas = (piezas ?? [])
      .map((p) => (p.composicion as { escena?: { id?: string } } | null)?.escena?.id)
      .filter((id): id is string => Boolean(id));
    const elegida = primeraEscenaAprobada(escenas ?? [], { ids: usadas, rutas: (comoFoto ?? []).map((f) => f.ruta as string) }, productoId);
    if (!elegida?.ruta) return null;
    const imagen = await bajarImagen(db, elegida.ruta);
    return imagen ? { id: elegida.id, ...imagen } : null;
  } catch (e) {
    console.error('escena de referencia', (e as Error)?.message ?? e);
    return null;
  }
}

/** Los modelos que de verdad usa cada nivel aquí, con los secretos que los reemplazan. */
function nivelesEnUso(): Record<NivelDeDetalle, NivelDeModelos> {
  return Object.fromEntries(NIVELES_DE_DETALLE.map((n) => [n, {
    ...NIVELES[n],
    escenas: { ...NIVELES[n].escenas, modelo: modeloDeEscenas(n) },
  }])) as Record<NivelDeDetalle, NivelDeModelos>;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const usuario = supabaseDelUsuario(req);
  const { data: sesion } = await usuario.auth.getUser();
  if (!sesion?.user) return error('Inicia sesión para continuar', 401);

  const cuerpo = await req.json().catch(() => ({})) as Record<string, unknown>;
  const { clave } = claveDeImagen();

  if (cuerpo.accion === 'modelos') {
    try {
      const enUso = nivelesEnUso();
      const texto = claveDeTexto();
      const [deTexto, deImagen] = await Promise.all([
        texto.gratuita ? listarModelosGemini({ clave: texto.clave }) : null,
        listarModelosGemini({ clave }),
      ]);
      const fichas = modeloDeFichas();
      return json({
        disponibles: disponibilidadDeNiveles(deImagen, enUso),
        textos_gratis: texto.gratuita,
        fichas: { modelo: fichas, disponible: (deTexto ?? deImagen).some((m) => m.replace(/^models\//, '') === fichas) },
        modelos: Object.fromEntries(NIVELES_DE_DETALLE.map((n) => [n, { escenas: enUso[n].escenas.modelo }])),
      });
    } catch {
      return error('No pudimos preguntar a Gemini qué modelos tiene tu clave', 502);
    }
  }

  if (cuerpo.accion !== 'generar') return error('Acción desconocida');
  const pedido = PedidoDeEscena.safeParse(cuerpo);
  if (!pedido.success) return error(pedido.error.issues[0]?.message ?? 'Pedido no válido');
  const { negocio_id: negocioId, producto_id: productoId, idea, nivel: nivelPedido, formato, estilo_creativo: estiloCreativo } = pedido.data;

  // RLS: solo el dueño ve su negocio.
  const { data: negocio } = await usuario.from('negocios').select('id, nombre, rubro, frase, nivel_detalle').eq('id', negocioId).maybeSingle();
  if (!negocio) return error('No encontramos tu negocio', 403);

  const db = supabaseServicio();
  const [
    { data: producto, error: e1 },
    { data: marca, error: e2 },
    { data: escenas, error: e3 },
    { data: fotos, error: e4 },
    { data: piezas, error: e5 },
  ] = await Promise.all([
    db.from('productos').select('id, nombre, tipo').eq('id', productoId).eq('negocio_id', negocioId).maybeSingle(),
    db.from('marcas').select('id, estilo, paleta, estilo_fotografico').eq('negocio_id', negocioId).eq('estado', 'aprobada')
      .order('version', { ascending: false }).limit(1).maybeSingle(),
    db.from('escenas').select('estado').eq('producto_id', productoId),
    db.from('fotos').select('id, ruta, tipo, procedencia, aprobada, created_at').eq('producto_id', productoId)
      .in('tipo', ['original', 'ilustrativa']),
    db.from('piezas').select('composicion, created_at').eq('producto_id', productoId)
      .order('created_at', { ascending: false }).limit(1),
  ]);
  if (e1 || e2 || e3 || e4 || e5) return error('No pudimos leer tu producto. Intenta de nuevo.', 500);
  if (!producto) return error('Ese producto no es de tu negocio', 403);
  if (!marca) return error('Primero aprueba tu marca: la escena usa sus colores y su estilo.', 409);
  if (quedanEscenas(escenas ?? []) === 0) return error('Este producto ya tiene 3 escenas, el máximo.', 409);

  // La referencia: el producto recortado si el dueño lo recortó, si no su foto.
  const recorte = (piezas?.[0]?.composicion as { recorte?: { ruta?: string } } | null)?.recorte?.ruta;
  const foto = fotoParaDisenar(fotos ?? []);
  // Sin foto, la imagen se crea solo con el nombre (el dueño la puede usar como foto del producto).
  const ruta = recorte ?? foto?.ruta;
  let referencia: { mime: string; base64: string } | null = null;
  if (ruta) {
    const mime = recorte ? 'image/png' : tipoDeImagen(ruta);
    if (!FORMATOS_DE_REFERENCIA.has(mime)) return error('Para crear una escena, la foto debe ser JPG, PNG o WEBP.', 409);
    const { data: archivo, error: e6 } = await db.storage.from(BUCKET).download(ruta);
    if (e6 || !archivo) return error('No pudimos leer la foto del producto.', 500);
    if (archivo.size > TAMANO_MAXIMO_PARA_ANALIZAR) return error('La foto es muy pesada para crear una escena. Prueba con una más liviana.', 409);
    referencia = { mime, base64: aBase64(new Uint8Array(await archivo.arrayBuffer())) };
  }

  // El estilo del catálogo y la escena aprobada de referencia, a la vez.
  const paleta = marca.paleta as { rol: string; hex: string }[];
  const [estiloFotografico, deEstilo] = await Promise.all([
    estiloDelCatalogo(db, negocio, { id: marca.id, estilo: marca.estilo, paleta, estilo_fotografico: marca.estilo_fotografico }),
    escenaDeReferencia(db, negocioId, productoId),
  ]);

  const nivel = nivelPedido ?? nivelDe(negocio.nivel_detalle);
  const modelo = modeloDeEscenas(nivel);
  const tamano = tamanoDeEscenas(nivel);
  const plan = planDeEscena({
    negocio: { nombre: negocio.nombre, rubro: negocio.rubro, frase: negocio.frase },
    marca: { estilo: marca.estilo, paleta },
    producto: { nombre: producto.nombre, tipo: producto.tipo },
    idea,
    anteriores: (escenas ?? []).filter((e) => e.estado !== 'fallida').length,
    sinReferencia: !referencia,
    formato,
    estiloFotografico,
    conReferenciaDeEstilo: Boolean(deEstilo),
    estiloCreativo,
  });
  // La base vuelve a revisar el tope: dos pedidos a la vez no lo pasan.
  const { data: fila, error: e7 } = await db.from('escenas').insert({
    negocio_id: negocioId, producto_id: productoId, nivel, modelo, idea: idea || null,
    formato: plan.formato, estilo: plan.estilo, tamano, estilo_de: deEstilo?.id ?? null,
  }).select('id').single();
  if (e7 || !fila) return error('Este producto ya tiene 3 escenas, el máximo.', 409);

  try {
    const pedirImagen = (conTamano: typeof tamano) => generarImagenGemini({
      clave, modelo, referencia, referenciaDeEstilo: deEstilo, proporcion: plan.proporcion, tamano: conTamano, instrucciones: plan.instrucciones,
    });
    // Si Gemini rechaza el tamaño (400, que no se cobra), se pide otra vez en 1K.
    let tamanoUsado = tamano;
    const imagen = await pedirImagen(tamano).catch((e) => {
      if (!tamano || tamano === '1K' || !/Gemini respondió 400/.test(String((e as Error)?.message))) throw e;
      tamanoUsado = null;
      return pedirImagen(null);
    });
    if (tamanoUsado !== tamano) await db.from('escenas').update({ tamano: '1K' }).eq('id', fila.id);
    // El costo real: la imagen según su tamaño, más la foto y las instrucciones
    // que se mandaron y lo que pensó. Sin datos de uso, el precio publicado.
    const costo = (imagen.uso && costoDeImagenGemini(imagen.uso.modelo, 1, imagen.uso.tokens_entrada, tamanoUsado, imagen.uso.tokens_pensados))
      ?? costoDeEscena(nivel, tamanoUsado ?? '1K');
    const destino = `${negocioId}/${productoId}/escena-${fila.id}.${imagen.mime === 'image/png' ? 'png' : 'jpg'}`;
    const bytes = Uint8Array.from(atob(imagen.base64), (c) => c.charCodeAt(0));
    const subida = await db.storage.from(BUCKET).upload(destino, bytes, { contentType: imagen.mime });
    if (subida.error) throw new Error('No se pudo guardar la escena');
    // Antes de que el dueño la use: ¿el producto se ve igual que en su foto?
    // Con la clave gratuita; si la revisión falla, la escena queda sin revisar.
    let revision: { fiel: boolean; aviso?: string | null } | null = null;
    if (referencia) {
      try {
        const anotar = anotadorDeCostos(db, { negocio_id: negocioId, producto_id: productoId, agente: 'fidelidad' });
        ({ revision } = await revisarFidelidad(clienteModelo('MODELO_MARCA', anotar), {
          producto: { nombre: producto.nombre, tipo: producto.tipo },
          original: referencia,
          generada: { mime: imagen.mime, base64: imagen.base64 },
        }));
      } catch (e) {
        console.error('revisión de fidelidad', (e as Error)?.message ?? e);
      }
    }
    const { data: lista, error: e8 } = await db.from('escenas').update({
      estado: 'lista', ruta: destino, costo_usd: costo, fiel: revision?.fiel ?? null, aviso: revision?.aviso ?? null,
    }).eq('id', fila.id).select('*').single();
    if (e8) throw e8;
    await registrarCosto(db, {
      negocio_id: negocioId, producto_id: productoId, agente: 'escenas',
      servicio: 'gemini', tipo: 'imagen', modelo, imagenes: 1,
      tokens_entrada: imagen.uso?.tokens_entrada ?? null,
      tokens_salida: imagen.uso?.tokens_pensados ?? null,
      costo_usd: costo,
    });
    return json({ escena: lista });
  } catch (e) {
    const mensaje = String((e as Error)?.message ?? e);
    const sinModelo = /Gemini respondió (400|403|404)/.test(mensaje);
    const sinCupo = /Gemini respondió 429/.test(mensaje);
    const motivo = sinModelo
      ? `Tu clave de Gemini no pudo usar el modelo ${modelo}. Prueba con otro nivel de detalle.`
      : sinCupo
        ? 'Gemini no tiene cupo ahora para tu clave. Intenta en unos minutos.'
        : /bloqueó|sin imagen/.test(mensaje)
          ? 'Gemini no devolvió una imagen para este pedido. Prueba con otra idea.'
          : 'No pudimos crear la escena. Intenta de nuevo.';
    // Una escena fallida no cuenta para el tope.
    await db.from('escenas').update({ estado: 'fallida', error: motivo }).eq('id', fila.id);
    return error(motivo, 502);
  }
});
