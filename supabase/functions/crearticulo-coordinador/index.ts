// Coordinador (US-CRE-12, HU04, HU05). Lo llama la web del dueño con su sesión.
// Verifica con RLS que el negocio sea suyo, registra sus decisiones en
// aprobaciones (solo inserción) y mueve la máquina de estados.
import { z } from 'zod';
import {
  describirErrores,
  edicionManualDisponible,
  ErrorDeTransicion,
  PropuestaMarca,
  transicion,
  versionSiguiente,
} from '@crearticulo/agents';
import { aplicarEvento, ultimaEjecucion } from '../_shared/coordinacion.ts';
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
]);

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
        return json({ estado, edicion_manual: edicionManualDisponible(estado) });
      }

      case 'pedir_otra_propuesta': {
        transicion(await ultimaEjecucion(db, negocio.id), { tipo: 'pedir_otra_propuesta' });
        await db.from('marcas').update({ estado: 'rechazada' }).eq('negocio_id', negocio.id).eq('estado', 'propuesta');
        return json({ estado: await aplicarEvento(db, negocio.id, { tipo: 'pedir_otra_propuesta' }) });
      }

      case 'marca_manual': {
        const ejecucion = await ultimaEjecucion(db, negocio.id);
        if (!ejecucion || !edicionManualDisponible(ejecucion)) {
          return error('La edición a mano se ofrece después de 3 rechazos', 409);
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
    }
  } catch (e) {
    if (e instanceof ErrorDeTransicion) return error(e.message, 409);
    console.error('Coordinador falló', e);
    return error('No se pudo completar el pedido', 500);
  }
});
