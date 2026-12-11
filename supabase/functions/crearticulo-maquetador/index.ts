// Maquetador (HU10). El coordinador lo lanza una sola vez, cuando el dueño
// terminó de revisar las imágenes. Escribe el pie de publicación de cada
// producto o servicio y de cada página del catálogo. Los del producto quedan en
// su pieza vigente; los de la portada y las secciones, en la salida del paso.
// El PDF, los JPG y la hoja de cálculo se arman en el navegador del dueño.
import {
  construirEntradaMaquetador,
  escribirPies,
  fichasVigentes,
  piezasVigentes,
} from '@crearticulo/agents';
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
  const toma = await tomarPaso(db, cuerpo.paso_id, 'maquetador');
  if ('respuesta' in toma) return toma.respuesta;
  const { paso } = toma;

  try {
    const [
      { data: negocio, error: e1 },
      { data: marca, error: e2 },
      { data: productos, error: e3 },
      { data: categorias, error: e4 },
    ] = await Promise.all([
      db.from('negocios').select('nombre, rubro, frase, moneda, redes_sociales').eq('id', paso.negocio_id).single(),
      db.from('marcas').select('id, tono_voz').eq('negocio_id', paso.negocio_id).eq('estado', 'aprobada')
        .order('version', { ascending: false }).limit(1).single(),
      db.from('productos').select('id, tipo, precio').eq('negocio_id', paso.negocio_id).eq('estado', 'activo')
        .order('orden').order('created_at'),
      db.from('categorias').select('id, nombre, orden, padre_id').eq('negocio_id', paso.negocio_id),
    ]);
    if (e1 || e2 || e3 || e4) throw e1 ?? e2 ?? e3 ?? e4;
    const ids = (productos ?? []).map((p) => p.id as string);

    const [{ data: fichas, error: e5 }, { data: tags, error: e6 }, { data: piezas, error: e7 }] = await Promise.all([
      db.from('fichas').select('producto_id, version, categoria_id, nombre, descripcion').in('producto_id', ids),
      db.from('producto_tags').select('producto_id, tags(nombre)').in('producto_id', ids),
      db.from('piezas').select('id, producto_id, created_at').eq('negocio_id', paso.negocio_id).not('producto_id', 'is', null),
    ]);
    if (e5 || e6 || e7) throw e5 ?? e6 ?? e7;

    const tagsDe: Record<string, string[]> = {};
    for (const fila of tags ?? []) {
      const nombre = (fila.tags as unknown as { nombre: string } | null)?.nombre;
      if (nombre) (tagsDe[fila.producto_id as string] ??= []).push(nombre);
    }

    const entrada = construirEntradaMaquetador({
      negocio: negocio as { nombre: string; rubro: string; frase: string; moneda: string; redes_sociales: Record<string, string> },
      marca,
      categorias: categorias ?? [],
      fichas: fichasVigentes(fichas ?? []),
      productos: (productos ?? []).map((p) => ({ ...p, precio: p.precio === null ? null : Number(p.precio) })),
      tags: tagsDe,
    });
    const { pies, llamadas, error: aviso } = await escribirPies(entrada, clienteModelo('MODELO_MARCA', costosDelPaso(db, paso, 'maquetador')));

    // El pie de cada producto queda con su imagen vigente.
    for (const pieza of piezasVigentes((piezas ?? []) as { id: string; producto_id: string; created_at: string }[])) {
      const pie = pies.productos[pieza.producto_id];
      if (!pie) continue;
      const { error: e8 } = await db.from('piezas').update({ pie_publicacion: pie }).eq('id', pieza.id);
      if (e8) throw e8;
    }

    await terminarPaso(db, paso, 'maquetador', {
      pies, marca_id: marca.id, llamadas, ...(aviso ? { aviso } : {}),
    });
    return json({ ok: true, origen: pies.origen });
  } catch (e) {
    return fallarPaso(db, paso, 'maquetador', e, 'No se pudieron escribir los textos para redes');
  }
});
