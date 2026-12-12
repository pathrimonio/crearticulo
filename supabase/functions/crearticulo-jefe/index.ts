// El Jefe de equipo. Con la instrucción inicial de la persona (y sus fotos
// achicadas) entiende el negocio y lo que vende; con un pedido de cambio en
// palabras, lo reparte en acciones para el agente que toca. Usa Gemini con la
// clave gratuita. No guarda nada: el navegador sigue con el alta o con las
// acciones por los mismos caminos de siempre, y si esta función falla, usa
// las reglas propias del Jefe.
import { entenderCambio, entenderEncargo, PedidoDeCambio, PedidoDeEncargo } from '@crearticulo/agents';
import { supabaseDelUsuario, supabaseServicio } from '../_shared/clientes.ts';
import { anotadorDeCostos } from '../_shared/costos.ts';
import { CORS, error, json } from '../_shared/http.ts';
import { clienteModelo } from '../_shared/modelo.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const usuario = supabaseDelUsuario(req);
  const { data: sesion } = await usuario.auth.getUser();
  if (!sesion?.user) return error('Inicia sesión para continuar', 401);

  const cuerpo = await req.json().catch(() => ({}));

  const encargo = PedidoDeEncargo.safeParse(cuerpo);
  if (encargo.success) {
    try {
      // Todavía no hay negocio: la llamada usa la clave gratuita y no se anota.
      return json({ encargo: await entenderEncargo(clienteModelo('MODELO_MARCA'), encargo.data) });
    } catch (e) {
      console.error('jefe encargo', e);
      return error('El Jefe no pudo entender la instrucción', 502);
    }
  }

  const cambio = PedidoDeCambio.safeParse(cuerpo);
  if (!cambio.success) return error('El pedido no es válido');
  // RLS: solo el dueño ve su negocio.
  const { data: negocio } = await usuario.from('negocios').select('id').eq('id', cambio.data.negocio_id).maybeSingle();
  if (!negocio) return error('No encontramos tu negocio', 403);
  try {
    const anotar = anotadorDeCostos(supabaseServicio(), { negocio_id: cambio.data.negocio_id, agente: 'jefe' });
    return json({ cambio: await entenderCambio(clienteModelo('MODELO_RAPIDO', anotar), cambio.data) });
  } catch (e) {
    console.error('jefe cambio', e);
    return error('El Jefe no pudo entender el pedido', 502);
  }
});
