-- Preferencias de imagen por tipo de producto.
--
-- Cada vez que el dueño aprueba una imagen del Diseñador, vuelve a su foto
-- original o pide otra versión con un comentario, queda una corrección con la
-- sección (categoría) y el tipo de oferta del producto en ese momento. El
-- Diseñador lee las correcciones de la misma sección (o, si no hay, las de
-- todos los productos o servicios del negocio) como preferencias para las
-- siguientes imágenes, para que se parezcan más a lo que el dueño quiere.
--
-- Solo la escriben las funciones (service_role). El dueño la puede leer.
create table crearticulo.correcciones_imagen (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  producto_id uuid references crearticulo.productos (id) on delete set null,
  categoria_id uuid references crearticulo.categorias (id) on delete set null,
  tipo_oferta text not null default 'producto' check (tipo_oferta in ('producto', 'servicio')),
  pieza_id uuid references crearticulo.piezas (id) on delete set null,
  clase text not null check (clase in ('aprobada', 'original', 'otra')),
  comentario text check (comentario is null or char_length(comentario) <= 500),
  composicion jsonb not null default '{}'::jsonb check (jsonb_typeof(composicion) = 'object'),
  en_bloque boolean not null default false,
  created_at timestamptz not null default now(),
  -- Pedir otra versión siempre lleva el comentario de lo que se quiere.
  check (clase <> 'otra' or comentario is not null)
);

comment on table crearticulo.correcciones_imagen is
  'Decisiones del dueño sobre las imágenes del Diseñador, por sección y tipo de producto: el Diseñador las usa como preferencias';
comment on column crearticulo.correcciones_imagen.clase is
  'aprobada: aceptó la propuesta; original: volvió a su foto; otra: pidió otra versión con comentario';
comment on column crearticulo.correcciones_imagen.composicion is
  'La composición que el dueño juzgó (encuadre, ajustes, fondo)';
comment on column crearticulo.correcciones_imagen.en_bloque is
  'La aprobó con "Aprobar todas", sin revisarla una por una';

create index correcciones_imagen_negocio_idx
  on crearticulo.correcciones_imagen (negocio_id, created_at desc);

alter table crearticulo.correcciones_imagen enable row level security;

create policy correcciones_imagen_ver on crearticulo.correcciones_imagen for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());

revoke all on crearticulo.correcciones_imagen from anon, public;
grant select on crearticulo.correcciones_imagen to authenticated;
grant all on crearticulo.correcciones_imagen to service_role;
