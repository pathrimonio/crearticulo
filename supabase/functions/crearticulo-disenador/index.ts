// Diseñador de imagen (HU07). El coordinador lanza un paso por cada producto o
// servicio, y otro cuando el dueño pide rehacer una pieza (HU09). Mira la foto
// original y guarda una pieza con su composición: encuadre, luz y color, y el
// fondo de la marca. La foto original no se modifica nunca.
import {
  aBase64,
  categoriaVigente,
  composicionOriginal,
  type CorreccionDeImagen,
  construirEntradaDisenador,
  disenarPieza,
  fotoParaDisenar,
  resumirPreferencias,
  TAMANO_MAXIMO_PARA_ANALIZAR,
  tipoDeImagen,
  type Composicion,
  type ImagenParaModelo,
} from '@crearticulo/agents';
import { esLlamadaInterna, supabaseServicio } from '../_shared/clientes.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { costosDelPaso } from '../_shared/costos.ts';
import { clienteModelo } from '../_shared/modelo.ts';
import { fallarPaso, terminarPaso, tomarPaso } from '../_shared/pasos.ts';

const BUCKET = 'crearticulo-fotos';
const PLANTILLA = 'catalogo-producto';

/** Los formatos que el modelo puede ver. Una foto HEIC se usa tal cual. */
const FORMATOS_ANALIZABLES = new Set(['image/jpeg', 'image/png', 'image/webp']);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!esLlamadaInterna(req)) return error('Solo el coordinador puede llamar a este agente', 403);

  const cuerpo = await req.json().catch(() => ({})) as { paso_id?: string };
  if (!cuerpo.paso_id) return error('Falta paso_id');

  const db = supabaseServicio();
  const toma = await tomarPaso(db, cuerpo.paso_id, 'disenador');
  if ('respuesta' in toma) return toma.respuesta;
  const { paso } = toma;
  if (!paso.producto_id) return fallarPaso(db, paso, 'disenador', new Error('paso sin producto'), 'El paso no indica el producto');
  const productoId = paso.producto_id;

  try {
    const [
      { data: datosPaso, error: e1 },
      { data: negocio, error: e2 },
      { data: producto, error: e3 },
      { data: marca, error: e4 },
      { data: fotos, error: e5 },
      { data: fichas, error: e8 },
      { data: correcciones, error: e9 },
    ] = await Promise.all([
      db.from('pasos_agente').select('entrada').eq('id', paso.id).single(),
      db.from('negocios').select('nombre, rubro').eq('id', paso.negocio_id).single(),
      db.from('productos').select('tipo, nombre').eq('id', productoId).single(),
      db.from('marcas').select('id, estilo, paleta').eq('negocio_id', paso.negocio_id).eq('estado', 'aprobada')
        .order('version', { ascending: false }).limit(1).single(),
      // La foto de la marca que aprobó el dueño, o si no hay, la que él subió (US-CRE-21).
      db.from('fotos').select('id, ruta, tipo, procedencia, aprobada, created_at').eq('producto_id', productoId)
        .in('tipo', ['original', 'ilustrativa']),
      db.from('fichas').select('producto_id, version, categoria_id').eq('producto_id', productoId),
      // Lo que el dueño corrigió antes en sus imágenes: las más recientes alcanzan.
      db.from('correcciones_imagen').select('clase, categoria_id, tipo_oferta, comentario, composicion, created_at')
        .eq('negocio_id', paso.negocio_id).order('created_at', { ascending: false }).limit(200),
    ]);
    if (e1 || e2 || e3 || e4 || e5 || e8 || e9) throw e1 ?? e2 ?? e3 ?? e4 ?? e5 ?? e8 ?? e9;

    const feedback = (datosPaso.entrada as { feedback?: string } | null)?.feedback ?? null;
    const categoriaId = categoriaVigente(fichas ?? []).get(productoId) ?? null;
    let categoria: string | null = null;
    if (categoriaId) {
      const { data } = await db.from('categorias').select('nombre').eq('id', categoriaId).maybeSingle();
      categoria = data?.nombre ?? null;
    }
    const preferencias = resumirPreferencias(
      (correcciones ?? []) as CorreccionDeImagen[],
      { tipo: producto.tipo, categoria_id: categoriaId, categoria },
      { sinComentario: feedback },
    );

    // Si el dueño pidió otra, la última pieza del producto es la que no le gustó:
    // el Diseñador la recibe para proponer algo que se vea distinto.
    let anterior: unknown = null;
    if (feedback) {
      const { data: previas, error: e10 } = await db.from('piezas').select('composicion')
        .eq('producto_id', productoId).order('created_at', { ascending: false }).limit(1);
      if (e10) throw e10;
      anterior = previas?.[0]?.composicion ?? null;
    }

    const entrada = construirEntradaDisenador({
      negocio,
      marca: { estilo: marca.estilo, paleta: marca.paleta as { rol: string; hex: string }[] },
      producto,
      feedback,
      anterior,
      preferencias,
    });

    const foto = fotoParaDisenar(fotos ?? []);
    let composicion: Composicion;
    let llamadas = 0;
    let aviso: string | undefined;
    if (!foto) {
      ({ composicion, llamadas } = await disenarPieza(entrada, null, clienteModelo('MODELO_RAPIDO', costosDelPaso(db, paso, 'disenador'))));
    } else {
      const mime = tipoDeImagen(foto.ruta);
      let imagen: ImagenParaModelo | null = null;
      if (FORMATOS_ANALIZABLES.has(mime)) {
        const { data: archivo, error: e6 } = await db.storage.from(BUCKET).download(foto.ruta);
        if (e6) throw e6;
        if (archivo.size <= TAMANO_MAXIMO_PARA_ANALIZAR) {
          imagen = { mime, base64: aBase64(new Uint8Array(await archivo.arrayBuffer())) };
        }
      }
      if (imagen) {
        const resultado = await disenarPieza(entrada, imagen, clienteModelo('MODELO_RAPIDO', costosDelPaso(db, paso, 'disenador')));
        ({ composicion, llamadas } = resultado);
        aviso = resultado.error;
      } else {
        composicion = composicionOriginal('respaldo', 'Usamos tu foto tal cual: su formato o tamaño no se puede analizar.');
      }
    }

    const { data: pieza, error: e7 } = await db.from('piezas').insert({
      negocio_id: paso.negocio_id,
      producto_id: productoId,
      plantilla_id: PLANTILLA,
      foto_id: foto?.id ?? null,
      marca_id: marca.id,
      composicion,
    }).select('id').single();
    if (e7) throw e7;

    await terminarPaso(db, paso, 'disenador', {
      pieza_id: pieza.id, origen: composicion.origen, llamadas, ...(aviso ? { aviso } : {}),
      ...(preferencias ? { preferencias: preferencias.correcciones } : {}),
    });
    return json({ ok: true, pieza_id: pieza.id, origen: composicion.origen });
  } catch (e) {
    return fallarPaso(db, paso, 'disenador', e, 'No se pudo preparar la imagen');
  }
});
