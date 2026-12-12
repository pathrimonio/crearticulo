import type { Marca } from '@crearticulo/agents';
import type { NegocioGuardado, Situacion } from '../servicio/tipos.ts';
import { FichaDeTienda, Historia, PostDeFeed, type Perfil } from './SimulacionEnRedes.tsx';

/**
 * Al terminar, Catalia muestra en la conversación cómo se verá el catálogo
 * compartido: un post, una historia y una ficha del catálogo de WhatsApp.
 * Son vistas pequeñas; las piezas reales se descargan en Descargas.
 */
export function RedesEnLaConversacion({ negocio, situacion, marca, imagenes, alIr }: {
  negocio: NegocioGuardado;
  situacion: Situacion;
  marca: Marca | null;
  /** La foto que quedó para cada producto, por id (la propia o la que eligió en la conversación). */
  imagenes: Record<string, string>;
  alIr: (seccion: 'descargas') => void;
}) {
  const producto = negocio.productos.find((p) => imagenes[p.id] ?? p.foto_url) ?? null;
  const imagen = producto ? (imagenes[producto.id] ?? producto.foto_url) : null;
  if (!producto || !imagen) return null;
  const perfil: Perfil = {
    usuario: negocio.redes?.instagram?.replace(/^@/, '') || negocio.nombre,
    logoUrl: negocio.logo_url ?? null,
    color: marca?.paleta.find((c) => c.rol === 'primario')?.hex ?? marca?.paleta[0]?.hex ?? '#1C1917',
  };
  const texto = situacion.pies?.productos[producto.id] ?? situacion.pies?.portada ?? `${producto.nombre} en ${negocio.nombre}.`;
  const precio = producto.precio !== null ? `${negocio.moneda} ${producto.precio}` : null;
  const vistas = [
    { titulo: 'Post de Instagram', vista: <PostDeFeed perfil={perfil} ancho={1080} alto={1350} texto={texto} medio={<img src={imagen} alt="" className="h-full w-full object-cover" />} /> },
    { titulo: 'Historia', vista: <Historia perfil={perfil} imagen={imagen} alt="" /> },
    { titulo: 'Catálogo de WhatsApp', vista: <FichaDeTienda perfil={perfil} imagen={imagen} alt="" nombre={producto.nombre} precio={precio} descripcion={null} boton="Enviar mensaje al negocio" /> },
  ];

  return (
    <div className="space-y-2">
      <ul aria-label={`Cómo se ve ${producto.nombre} al compartirlo`} className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {vistas.map((v) => (
          <li key={v.titulo} className="w-[12.5rem] shrink-0 snap-start">
            <p className="mb-1 text-xs font-semibold text-stone-600">{v.titulo}</p>
            {/* Las vistas están hechas para 22rem: aquí se ven a escala, sin que se puedan tocar. */}
            <div aria-hidden="true" ref={(el) => el?.setAttribute('inert', '')} className="pointer-events-none origin-top-left" style={{ zoom: 0.56 }}>{v.vista}</div>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => alIr('descargas')} className="inline-flex h-10 items-center rounded-xl bg-stone-900 px-4 text-sm font-semibold text-white transition hover:bg-stone-800">
        Descargar las piezas para redes
      </button>
    </div>
  );
}
