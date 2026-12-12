// Imagen de referencia para el editor de flyers. El dueño sube un flyer que le
// gusta y Gemini, con la clave gratuita, lee su estilo: la plantilla más
// parecida, el tono del fondo, dónde va cada cosa, los adornos y el tipo de
// letra. Devuelve solo esa "receta": el navegador arma el flyer por capas con
// los colores, las fuentes y los datos del negocio. Nunca copia textos, logos
// ni marcas de la referencia, y la imagen no se guarda.
import { leerReferencia, PedidoDeReferencia } from '@crearticulo/agents';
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
  const pedido = PedidoDeReferencia.safeParse(cuerpo);
  if (!pedido.success) return error('La imagen no es válida: usa un JPG, PNG o WebP de menos de 2 MB');
  const { negocio_id: negocioId, imagen } = pedido.data;

  // RLS: solo el dueño ve su negocio.
  const { data: negocio } = await usuario.from('negocios').select('id').eq('id', negocioId).maybeSingle();
  if (!negocio) return error('No encontramos tu negocio', 403);

  try {
    const anotar = anotadorDeCostos(supabaseServicio(), { negocio_id: negocioId, agente: 'referencia' });
    const { receta } = await leerReferencia(clienteModelo('MODELO_MARCA', anotar), imagen);
    return json({ receta });
  } catch (e) {
    console.error('referencia', e);
    return error('No pudimos leer el estilo de esa imagen. Prueba con otra.', 502);
  }
});
