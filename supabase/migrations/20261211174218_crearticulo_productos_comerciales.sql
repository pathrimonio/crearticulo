-- Productos de marca comercial (US-CRE-21).
--
-- En el alta, el dueño escribe la descripción de cada producto o servicio (ya
-- existía la columna notas_dueno) y marca si un producto es de una marca que
-- existe en el mercado. Para esos productos, el Buscador lee la página del
-- producto en el sitio de la marca y propone fotos y datos técnicos. Ninguna
-- foto se usa sin que el dueño la apruebe, y cada una guarda de dónde salió.

alter table crearticulo.productos
  add column es_comercial boolean not null default false,
  add column marca_modelo text check (marca_modelo is null or length(marca_modelo) <= 120),
  add column enlace_oficial text check (
    enlace_oficial is null or (enlace_oficial ~ '^https://' and length(enlace_oficial) <= 500)
  ),
  add constraint productos_comercial_solo_producto check (not es_comercial or tipo = 'producto');

comment on column crearticulo.productos.notas_dueno is
  'La descripción del producto o servicio que escribió el dueño en el alta';
comment on column crearticulo.productos.es_comercial is
  'Producto de una marca que existe en el mercado: el Buscador propone fotos y datos de la marca';
comment on column crearticulo.productos.marca_modelo is
  'Marca y modelo según el dueño, para buscar el producto exacto';
comment on column crearticulo.productos.enlace_oficial is
  'Página del producto en el sitio de la marca, si el dueño la pegó';

-- Fotos que el Buscador encontró. Se proponen al dueño con su fuente; al
-- aprobar una, el coordinador la copia al bucket como foto ilustrativa
-- (fotos.tipo = 'ilustrativa', procedencia 'internet') y la enlaza aquí.
create table crearticulo.imagenes_encontradas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  producto_id uuid not null references crearticulo.productos (id) on delete cascade,
  paso_id uuid references crearticulo.pasos_agente (id) on delete set null,
  imagen_url text not null check (imagen_url ~ '^https://' and length(imagen_url) <= 2000),
  pagina_url text not null check (pagina_url ~ '^https://' and length(pagina_url) <= 2000),
  pagina_titulo text not null default '' check (length(pagina_titulo) <= 200),
  dominio text not null check (length(dominio) between 1 and 253),
  origen text not null check (origen in ('enlace_del_dueno', 'buscador_web')),
  de_la_marca boolean not null default false,
  estado text not null default 'propuesta' check (estado in ('propuesta', 'aprobada', 'descartada')),
  foto_id uuid references crearticulo.fotos (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (producto_id, imagen_url)
);
create index imagenes_encontradas_negocio_idx on crearticulo.imagenes_encontradas (negocio_id);
create index imagenes_encontradas_producto_idx on crearticulo.imagenes_encontradas (producto_id);

comment on table crearticulo.imagenes_encontradas is
  'Fotos de productos de marca encontradas en internet, con su fuente, a la espera de la decisión del dueño';

alter table crearticulo.imagenes_encontradas enable row level security;

-- El dueño solo mira; decidir pasa por el coordinador, que registra la decisión.
create policy imagenes_encontradas_ver on crearticulo.imagenes_encontradas for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());

revoke all on crearticulo.imagenes_encontradas from anon, public;
grant select on crearticulo.imagenes_encontradas to authenticated;
grant all on crearticulo.imagenes_encontradas to service_role;

-- La decisión del dueño sobre una foto encontrada queda en aprobaciones.
alter table crearticulo.aprobaciones drop constraint aprobaciones_entidad_check;
alter table crearticulo.aprobaciones add constraint aprobaciones_entidad_check
  check (entidad in ('marca', 'ficha', 'foto', 'pieza', 'imagen_encontrada'));

-- Muchas fotos de las marcas vienen en WEBP: el bucket de Crearticulo las acepta.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']
where id = 'crearticulo-fotos';
