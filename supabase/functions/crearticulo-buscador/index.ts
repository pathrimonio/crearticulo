// Buscador de productos (US-CRE-21). El coordinador lanza un paso por cada
// producto marcado como de marca comercial, mientras el Taxónomo ordena el
// catálogo. Lee la página del producto en el sitio de la marca (la que pegó el
// dueño o, si hay clave de Tavily, la que encuentra con la marca y el modelo), propone sus fotos
// con su fuente y resume sus datos para el Redactor. Nada se usa sin que el
// dueño lo revise: las fotos esperan su aprobación y los datos llegan a la
// ficha como no confirmados.
//
// Si no encuentra nada (no hay enlace ni buscador, la página no carga o es de
// otro producto), el paso termina igual con el motivo: buscar es una ayuda y
// no debe frenar el catálogo.
import {
  buscarEnTavily,
  consultaDeBusqueda,
  costoDeTavily,
  descargarPagina,
  dominioDe,
  elegirPagina,
  esSitioDeLaMarca,
  leerDatosDePagina,
  ordenarImagenes,
  PEDIDOS_DE_BUSQUEDA_POR_PRODUCTO,
  type ImagenCandidata,
  type PaginaLeida,
  type SalidaBuscador,
} from '@crearticulo/agents';
import { esLlamadaInterna, supabaseServicio } from '../_shared/clientes.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { costosDelPaso, registrarCosto } from '../_shared/costos.ts';
import { clienteModelo } from '../_shared/modelo.ts';
import { fallarPaso, terminarPaso, tomarPaso } from '../_shared/pasos.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!esLlamadaInterna(req)) return error('Solo el coordinador puede llamar a este agente', 403);

  const cuerpo = await req.json().catch(() => ({})) as { paso_id?: string };
  if (!cuerpo.paso_id) return error('Falta paso_id');

  const db = supabaseServicio();
  const toma = await tomarPaso(db, cuerpo.paso_id, 'buscador');
  if ('respuesta' in toma) return toma.respuesta;
  const { paso } = toma;
  if (!paso.producto_id) return fallarPaso(db, paso, 'buscador', new Error('paso sin producto'), 'El paso no indica el producto');
  const productoId = paso.producto_id;

  try {
    const [{ data: negocio, error: e1 }, { data: producto, error: e2 }] = await Promise.all([
      db.from('negocios').select('rubro').eq('id', paso.negocio_id).single(),
      db.from('productos').select('nombre, notas_dueno, es_comercial, marca_modelo, enlace_oficial').eq('id', productoId).single(),
    ]);
    if (e1 || e2) throw e1 ?? e2;

    const salida: SalidaBuscador = {
      fuente: null, caracteristicas: [], imagenes: 0, llamadas: 0, pedidos_de_busqueda: 0,
    };
    const candidatas: ImagenCandidata[] = [];
    let pagina: PaginaLeida | null = null;

    if (!producto.es_comercial) {
      salida.motivo = 'El producto no está marcado como de marca comercial';
    } else {
      // 1. La página que dio el dueño.
      if (producto.enlace_oficial) {
        try {
          pagina = await descargarPagina(producto.enlace_oficial);
        } catch (e) {
          salida.motivo = `No pudimos abrir el enlace que pegaste (${(e as Error).message})`;
        }
      }
      // 2. Si no hay, el buscador web, solo si existe su clave.
      const clave = Deno.env.get('TAVILY_API_KEY')?.trim();
      if (!producto.enlace_oficial && clave) {
        try {
          const consulta = consultaDeBusqueda(producto);
          const encontrado = await buscarEnTavily(consulta, { clave });
          salida.pedidos_de_busqueda = PEDIDOS_DE_BUSQUEDA_POR_PRODUCTO;
          await registrarCosto(db, {
            negocio_id: paso.negocio_id, producto_id: productoId, paso_id: paso.id, agente: 'buscador',
            servicio: 'tavily', tipo: 'busqueda', modelo: 'tavily-basic',
            creditos: encontrado.creditos, costo_usd: costoDeTavily(encontrado.creditos),
          });
          for (const imagen of encontrado.imagenes) {
            candidatas.push({ ...imagen, origen: 'buscador_web', de_la_marca: esSitioDeLaMarca(imagen.dominio, producto.marca_modelo) });
          }
          const elegida = elegirPagina(encontrado.paginas, producto.marca_modelo);
          if (elegida) pagina = await descargarPagina(elegida.url).catch(() => null);
          if (!elegida) salida.motivo = 'No encontramos la página del producto en el sitio de la marca';
        } catch (e) {
          salida.motivo = `El buscador web no respondió (${(e as Error).message})`;
        }
      } else if (!producto.enlace_oficial) {
        salida.motivo = 'Sin enlace de la marca: pega la página del producto para traer sus fotos y datos';
      }
    }

    if (pagina) {
      const deLaMarca = Boolean(producto.enlace_oficial) || esSitioDeLaMarca(pagina.dominio, producto.marca_modelo);
      // Las fotos de la página leída van primero.
      candidatas.unshift(...pagina.imagenes.map((imagen): ImagenCandidata => ({
        imagen_url: imagen,
        pagina_url: pagina!.url,
        pagina_titulo: pagina!.titulo,
        dominio: pagina!.dominio,
        origen: producto.enlace_oficial ? 'enlace_del_dueno' : 'buscador_web',
        de_la_marca: deLaMarca,
      })));
      try {
        const { datos, llamadas } = await leerDatosDePagina({
          negocio: { rubro: negocio.rubro },
          producto: {
            nombre: producto.nombre,
            marca_modelo: producto.marca_modelo ?? undefined,
            descripcion: producto.notas_dueno ?? undefined,
          },
          pagina: { url: pagina.url, dominio: pagina.dominio, titulo: pagina.titulo, texto: pagina.texto, datos: pagina.datos },
        }, clienteModelo('MODELO_RAPIDO', costosDelPaso(db, paso, 'buscador')));
        salida.llamadas = llamadas;
        if (datos.coincide) {
          salida.fuente = { url: pagina.url, dominio: dominioDe(pagina.url), titulo: pagina.titulo };
          salida.nombre_oficial = datos.nombre_oficial;
          salida.caracteristicas = datos.caracteristicas;
          delete salida.motivo;
        } else {
          salida.motivo = `La página no parece ser de este producto${datos.motivo ? `: ${datos.motivo}` : ''}`;
          // Las fotos de una página de otro producto no se proponen.
          candidatas.splice(0, pagina.imagenes.length);
        }
      } catch (e) {
        salida.motivo = `No pudimos leer los datos de la página (${(e as Error).message})`;
      }
    }

    const propuestas = ordenarImagenes(candidatas);
    if (propuestas.length > 0) {
      const { error: e3 } = await db.from('imagenes_encontradas').upsert(
        propuestas.map((c) => ({ ...c, negocio_id: paso.negocio_id, producto_id: productoId, paso_id: paso.id })),
        { onConflict: 'producto_id,imagen_url', ignoreDuplicates: true },
      );
      if (e3) throw e3;
    }
    salida.imagenes = propuestas.length;

    await terminarPaso(db, paso, 'buscador', salida);
    return json({ ok: true, imagenes: salida.imagenes, caracteristicas: salida.caracteristicas.length });
  } catch (e) {
    return fallarPaso(db, paso, 'buscador', e, 'No se pudo guardar lo que encontró el Buscador');
  }
});
