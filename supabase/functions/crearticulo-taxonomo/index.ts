// Taxónomo (HU06). Lo lanza el coordinador cuando el dueño aprueba la marca.
// Ordena lo que vende el negocio en secciones y subcategorías, le pone 2 a 6
// tags a cada producto o servicio, lo guarda y avisa al coordinador.
import { aplanarClasificacion, clasificarCatalogo, construirEntradaTaxonomo } from '@crearticulo/agents';
import { esLlamadaInterna, supabaseServicio } from '../_shared/clientes.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { costosDelPaso } from '../_shared/costos.ts';
import { clienteModelo } from '../_shared/modelo.ts';
import { fallarPaso, terminarPaso, tomarPaso } from '../_shared/pasos.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!esLlamadaInterna(req)) return error('Solo el coordinador puede llamar a este agente', 403);

  const cuerpo = await req.json().catch(() => ({})) as { paso_id?: string };
  if (!cuerpo.paso_id) return error('Falta paso_id');

  const db = supabaseServicio();
  const toma = await tomarPaso(db, cuerpo.paso_id, 'taxonomo');
  if ('respuesta' in toma) return toma.respuesta;
  const { paso } = toma;

  try {
    const [{ data: negocio, error: e1 }, { data: productos, error: e2 }, { data: marca, error: e3 }] = await Promise.all([
      db.from('negocios').select('nombre, frase, rubro, publico').eq('id', paso.negocio_id).single(),
      db.from('productos').select('id, tipo, nombre, precio, notas_dueno')
        .eq('negocio_id', paso.negocio_id).eq('estado', 'activo').order('orden'),
      db.from('marcas').select('tono_voz').eq('negocio_id', paso.negocio_id).eq('estado', 'aprobada')
        .order('version', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (e1 || e2 || e3) throw e1 ?? e2 ?? e3;
    const lista = productos ?? [];

    const entrada = construirEntradaTaxonomo(
      negocio,
      lista.map((p) => ({ ...p, precio: p.precio === null ? null : Number(p.precio) })),
      marca?.tono_voz ?? null,
    );
    const { clasificacion, llamadas } = await clasificarCatalogo(entrada, clienteModelo('MODELO_RAPIDO', costosDelPaso(db, paso, 'taxonomo')));
    const { categorias, categoriaDe, tagsDe } = aplanarClasificacion(clasificacion);

    // Si es un reintento, se reemplaza lo que haya dejado el intento anterior.
    // Borrar las categorías y tags del negocio borra también producto_tags.
    const borrarCat = await db.from('categorias').delete().eq('negocio_id', paso.negocio_id);
    if (borrarCat.error) throw borrarCat.error;
    const borrarTags = await db.from('tags').delete().eq('negocio_id', paso.negocio_id);
    if (borrarTags.error) throw borrarTags.error;

    // Primero las secciones, después las subcategorías con su padre.
    const idDe = new Map<string, string>();
    for (const nivel of [categorias.filter((c) => c.padre === null), categorias.filter((c) => c.padre !== null)]) {
      if (nivel.length === 0) continue;
      const { data, error: e } = await db.from('categorias').insert(nivel.map((c) => ({
        negocio_id: paso.negocio_id, nombre: c.nombre, orden: c.orden, padre_id: c.padre ? idDe.get(c.padre) : null,
      }))).select('id');
      if (e) throw e;
      nivel.forEach((c, i) => idDe.set(c.clave, data![i]!.id));
    }

    const nombresDeTags = [...new Set([...tagsDe.values()].flat())];
    const { data: tags, error: e4 } = await db.from('tags')
      .insert(nombresDeTags.map((nombre) => ({ negocio_id: paso.negocio_id, nombre })))
      .select('id, nombre');
    if (e4) throw e4;
    const idDeTag = new Map((tags ?? []).map((t) => [t.nombre as string, t.id as string]));

    const filas = lista.flatMap((p, i) => (tagsDe.get(i) ?? []).map((t) => ({ producto_id: p.id, tag_id: idDeTag.get(t)! })));
    if (filas.length > 0) {
      const { error: e5 } = await db.from('producto_tags').insert(filas);
      if (e5) throw e5;
    }

    // El Redactor lee de aquí la categoría de cada producto.
    const asignaciones = Object.fromEntries(lista.map((p, i) => [p.id, idDe.get(categoriaDe.get(i)!)!]));
    await terminarPaso(db, paso, 'taxonomo', {
      asignaciones, secciones: clasificacion.secciones.length, tags: nombresDeTags.length, llamadas,
    });
    return json({ ok: true, secciones: clasificacion.secciones.length, tags: nombresDeTags.length });
  } catch (e) {
    return fallarPaso(db, paso, 'taxonomo', e, 'No se pudo ordenar el catálogo');
  }
});
