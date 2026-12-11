-- Crearticulo: esquema inicial (16 tablas del modelo de datos del portal, DM-CRE-01 a DM-CRE-16).
--
-- Vive en el schema "crearticulo" dentro del proyecto de Supabase del portal,
-- sin tocar las tablas del portal (schema public). Usa los mismos usuarios de
-- auth: quien tiene cuenta en el portal entra a Crearticulo con ella.
-- Para que la web y las funciones lo usen, el schema "crearticulo" tiene que
-- estar en "Exposed schemas" (Project Settings > Data API).
--
-- Reglas:
--   * Cada dueño ve y edita solo su negocio (RLS por negocios.dueno_id).
--   * El administrador de Crearticulo puede leer todo.
--   * Los agentes escriben con la cuenta de servicio (service_role), que no pasa por RLS.
--   * aprobaciones es de solo inserción: nadie la edita ni la borra.

create schema if not exists crearticulo;
comment on schema crearticulo is 'Crearticulo: catálogos con marca propia para pequeños negocios';
grant usage on schema crearticulo to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Perfiles y roles de software (ROL-CRE-01 dueño, ROL-CRE-02 administrador)
-- ---------------------------------------------------------------------------
create table crearticulo.perfiles (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  rol text not null default 'dueno' check (rol in ('dueno', 'administrador')),
  nombre text,
  created_at timestamptz not null default now()
);

-- No se agrega un disparador en auth.users para no tocar el alta de usuarios
-- del portal: la web crea el perfil de dueño la primera vez que alguien entra.

create or replace function crearticulo.es_admin()
returns boolean
language sql
stable
security definer
set search_path = crearticulo, public
as $$
  select exists (
    select 1 from crearticulo.perfiles p
    where p.usuario_id = auth.uid() and p.rol = 'administrador'
  );
$$;

-- ---------------------------------------------------------------------------
-- Negocio, productos y fotos (HU01)
-- ---------------------------------------------------------------------------
create table crearticulo.negocios (
  id uuid primary key default gen_random_uuid(),
  dueno_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  frase text not null check (length(trim(frase)) > 0),
  rubro text not null check (length(trim(rubro)) > 0),
  publico text,
  moneda text not null default 'PEN' check (moneda ~ '^[A-Z]{3}$'),
  redes_sociales jsonb not null default '{}'::jsonb,
  branding_previo jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index negocios_dueno_idx on crearticulo.negocios (dueno_id);

create or replace function crearticulo.es_dueno(p_negocio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = crearticulo, public
as $$
  select exists (
    select 1 from crearticulo.negocios n
    where n.id = p_negocio_id and n.dueno_id = auth.uid()
  );
$$;

create table crearticulo.productos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  precio numeric(12, 2) check (precio is null or precio >= 0),
  notas_dueno text,
  orden integer not null default 0,
  estado text not null default 'activo' check (estado in ('activo', 'retirado')),
  created_at timestamptz not null default now()
);
create index productos_negocio_idx on crearticulo.productos (negocio_id);

create table crearticulo.fotos (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references crearticulo.productos (id) on delete cascade,
  tipo text not null check (tipo in ('original', 'recortada', 'mejorada', 'ilustrativa')),
  ruta text not null,
  derivada_de uuid references crearticulo.fotos (id) on delete set null,
  procedencia text not null default 'dueno',
  aprobada boolean,
  created_at timestamptz not null default now()
);
create index fotos_producto_idx on crearticulo.fotos (producto_id);

-- ---------------------------------------------------------------------------
-- Marca (HU02 a HU05)
-- ---------------------------------------------------------------------------
create table crearticulo.marcas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  version integer not null check (version > 0),
  paleta jsonb not null check (
    jsonb_typeof(paleta) = 'array'
    and jsonb_array_length(paleta) between 4 and 6
  ),
  tipografias jsonb not null,
  tono_voz text not null,
  estilo text,
  justificacion text,
  estado text not null default 'propuesta' check (estado in ('propuesta', 'aprobada', 'rechazada')),
  feedback text,
  origen text not null default 'agente' check (origen in ('agente', 'manual')),
  created_at timestamptz not null default now(),
  unique (negocio_id, version)
);

-- Solo una marca aprobada por negocio.
create unique index marcas_una_aprobada_idx on crearticulo.marcas (negocio_id) where estado = 'aprobada';

-- ---------------------------------------------------------------------------
-- Estructura y fichas (iteración 2, el esquema ya queda listo)
-- ---------------------------------------------------------------------------
create table crearticulo.categorias (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  padre_id uuid references crearticulo.categorias (id) on delete cascade,
  nombre text not null,
  orden integer not null default 0
);

create table crearticulo.tags (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  nombre text not null,
  unique (negocio_id, nombre)
);

create table crearticulo.producto_tags (
  producto_id uuid not null references crearticulo.productos (id) on delete cascade,
  tag_id uuid not null references crearticulo.tags (id) on delete cascade,
  primary key (producto_id, tag_id)
);

create table crearticulo.fichas (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references crearticulo.productos (id) on delete cascade,
  version integer not null default 1,
  nombre text not null,
  descripcion text not null,
  caracteristicas jsonb not null default '[]'::jsonb,
  categoria_id uuid references crearticulo.categorias (id) on delete set null,
  no_confirmados jsonb not null default '[]'::jsonb,
  origen text not null default 'agente' check (origen in ('agente', 'manual')),
  created_at timestamptz not null default now(),
  unique (producto_id, version)
);

-- ---------------------------------------------------------------------------
-- Plantillas, piezas y exportaciones (iteraciones 3 y 4)
-- ---------------------------------------------------------------------------
create table crearticulo.plantillas (
  id text primary key,
  tipo text not null check (tipo in ('catalogo', 'ficha_individual', 'post_cuadrado', 'historia', 'etiqueta')),
  nombre text not null,
  version integer not null default 1,
  referencias jsonb not null default '[]'::jsonb,
  activa boolean not null default true
);

create table crearticulo.piezas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  producto_id uuid references crearticulo.productos (id) on delete cascade,
  plantilla_id text not null references crearticulo.plantillas (id),
  foto_id uuid references crearticulo.fotos (id) on delete set null,
  marca_id uuid references crearticulo.marcas (id) on delete set null,
  ruta text,
  pie_publicacion text,
  aprobada boolean,
  created_at timestamptz not null default now()
);

create table crearticulo.exportaciones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  tipo text not null check (tipo in ('pdf', 'jpg', 'xlsx', 'zip')),
  ruta text not null,
  marca_id uuid references crearticulo.marcas (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Coordinador: ejecuciones y pasos de agente (US-CRE-12, avance en vivo)
-- ---------------------------------------------------------------------------
create table crearticulo.ejecuciones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  etapa text not null default 'marca' check (etapa in (
    'marca', 'aprobacion_marca', 'estructura', 'fichas', 'imagenes',
    'revision_imagenes', 'exportacion', 'terminada'
  )),
  estado text not null default 'activa' check (estado in (
    'activa', 'espera_dueno', 'completada', 'fallida', 'cancelada'
  )),
  rechazos_marca integer not null default 0 check (rechazos_marca >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Una sola ejecución viva por negocio.
create unique index ejecuciones_una_viva_idx on crearticulo.ejecuciones (negocio_id)
  where estado in ('activa', 'espera_dueno');

create table crearticulo.pasos_agente (
  id uuid primary key default gen_random_uuid(),
  ejecucion_id uuid not null references crearticulo.ejecuciones (id) on delete cascade,
  agente text not null check (agente in (
    'estratega', 'taxonomo', 'redactor', 'investigador', 'disenador',
    'maquetador', 'community_manager', 'revisor', 'buscador'
  )),
  producto_id uuid references crearticulo.productos (id) on delete cascade,
  estado text not null default 'en_cola' check (estado in ('en_cola', 'trabajando', 'listo', 'fallo')),
  intentos integer not null default 0 check (intentos >= 0),
  max_intentos integer not null default 3 check (max_intentos > 0),
  entrada jsonb not null default '{}'::jsonb,
  salida jsonb,
  error text,
  iniciado_at timestamptz,
  terminado_at timestamptz,
  created_at timestamptz not null default now()
);
create index pasos_agente_ejecucion_idx on crearticulo.pasos_agente (ejecucion_id);

-- ---------------------------------------------------------------------------
-- Aprobaciones del dueño (solo inserción)
-- ---------------------------------------------------------------------------
create table crearticulo.aprobaciones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  entidad text not null check (entidad in ('marca', 'ficha', 'foto', 'pieza')),
  entidad_id uuid not null,
  decision text not null check (decision in ('aprobada', 'rechazada', 'restaurada', 'editada')),
  comentario text,
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index aprobaciones_negocio_idx on crearticulo.aprobaciones (negocio_id);

create or replace function crearticulo.impedir_cambios()
returns trigger
language plpgsql
as $$
begin
  -- Se permite el borrado en cascada (cuando se borra el negocio o la cuenta
  -- del usuario), para no bloquear la baja de usuarios del portal.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'La tabla % es de solo inserción', tg_table_name
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger aprobaciones_solo_insercion
  before update or delete on crearticulo.aprobaciones
  for each row execute function crearticulo.impedir_cambios();

-- ---------------------------------------------------------------------------
-- Publicaciones (fase 2)
-- ---------------------------------------------------------------------------
create table crearticulo.publicaciones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  pieza_id uuid references crearticulo.piezas (id) on delete set null,
  fecha date,
  texto text not null,
  hashtags text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
create or replace function crearticulo.tocar_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger negocios_updated_at before update on crearticulo.negocios
  for each row execute function crearticulo.tocar_updated_at();
create trigger ejecuciones_updated_at before update on crearticulo.ejecuciones
  for each row execute function crearticulo.tocar_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table crearticulo.perfiles enable row level security;
alter table crearticulo.negocios enable row level security;
alter table crearticulo.productos enable row level security;
alter table crearticulo.fotos enable row level security;
alter table crearticulo.marcas enable row level security;
alter table crearticulo.categorias enable row level security;
alter table crearticulo.tags enable row level security;
alter table crearticulo.producto_tags enable row level security;
alter table crearticulo.fichas enable row level security;
alter table crearticulo.plantillas enable row level security;
alter table crearticulo.piezas enable row level security;
alter table crearticulo.exportaciones enable row level security;
alter table crearticulo.ejecuciones enable row level security;
alter table crearticulo.pasos_agente enable row level security;
alter table crearticulo.aprobaciones enable row level security;
alter table crearticulo.publicaciones enable row level security;

-- perfiles: cada uno ve el suyo y puede crearlo solo como dueño; el rol de
-- administrador se asigna a mano con la cuenta de servicio.
create policy perfiles_ver on crearticulo.perfiles for select to authenticated
  using (usuario_id = auth.uid() or crearticulo.es_admin());
create policy perfiles_crear on crearticulo.perfiles for insert to authenticated
  with check (usuario_id = auth.uid() and rol = 'dueno');

-- negocios
create policy negocios_ver on crearticulo.negocios for select to authenticated
  using (dueno_id = auth.uid() or crearticulo.es_admin());
create policy negocios_crear on crearticulo.negocios for insert to authenticated
  with check (dueno_id = auth.uid());
create policy negocios_editar on crearticulo.negocios for update to authenticated
  using (dueno_id = auth.uid()) with check (dueno_id = auth.uid());
create policy negocios_borrar on crearticulo.negocios for delete to authenticated
  using (dueno_id = auth.uid());

-- Tablas que cuelgan directo de un negocio y que el dueño edita.
create policy productos_ver on crearticulo.productos for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy productos_escribir on crearticulo.productos for all to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

create policy categorias_ver on crearticulo.categorias for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy categorias_escribir on crearticulo.categorias for all to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

create policy tags_ver on crearticulo.tags for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy tags_escribir on crearticulo.tags for all to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

create policy piezas_ver on crearticulo.piezas for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy piezas_editar on crearticulo.piezas for update to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

create policy exportaciones_ver on crearticulo.exportaciones for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());

create policy publicaciones_ver on crearticulo.publicaciones for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy publicaciones_escribir on crearticulo.publicaciones for all to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

-- Marcas: el dueño las ve y puede crear una versión manual; las propuestas
-- del agente y los cambios de estado los hace el coordinador con service_role.
create policy marcas_ver on crearticulo.marcas for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy marcas_crear_manual on crearticulo.marcas for insert to authenticated
  with check (crearticulo.es_dueno(negocio_id) and origen = 'manual' and estado = 'propuesta');

-- Tablas que cuelgan de un producto.
create policy fotos_ver on crearticulo.fotos for select to authenticated
  using (exists (
    select 1 from crearticulo.productos p
    where p.id = producto_id and (crearticulo.es_dueno(p.negocio_id) or crearticulo.es_admin())
  ));
create policy fotos_crear_original on crearticulo.fotos for insert to authenticated
  with check (
    tipo = 'original' and procedencia = 'dueno'
    and exists (select 1 from crearticulo.productos p where p.id = producto_id and crearticulo.es_dueno(p.negocio_id))
  );

create policy fichas_ver on crearticulo.fichas for select to authenticated
  using (exists (
    select 1 from crearticulo.productos p
    where p.id = producto_id and (crearticulo.es_dueno(p.negocio_id) or crearticulo.es_admin())
  ));

create policy producto_tags_ver on crearticulo.producto_tags for select to authenticated
  using (exists (
    select 1 from crearticulo.productos p
    where p.id = producto_id and (crearticulo.es_dueno(p.negocio_id) or crearticulo.es_admin())
  ));

-- Plantillas: catálogo común, solo lectura.
create policy plantillas_ver on crearticulo.plantillas for select to authenticated using (true);

-- Coordinador: el dueño solo mira; el avance lo escriben las funciones.
create policy ejecuciones_ver on crearticulo.ejecuciones for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());

create policy pasos_ver on crearticulo.pasos_agente for select to authenticated
  using (exists (
    select 1 from crearticulo.ejecuciones e
    where e.id = ejecucion_id and (crearticulo.es_dueno(e.negocio_id) or crearticulo.es_admin())
  ));

-- Aprobaciones: el dueño registra sus propias decisiones y las lee.
create policy aprobaciones_ver on crearticulo.aprobaciones for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy aprobaciones_crear on crearticulo.aprobaciones for insert to authenticated
  with check (crearticulo.es_dueno(negocio_id) and usuario_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Permisos de tabla (RLS filtra filas; estos GRANT dicen qué operaciones existen)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema crearticulo from anon, public;
grant select on all tables in schema crearticulo to authenticated;
grant insert on crearticulo.perfiles to authenticated;
grant insert, update, delete on crearticulo.negocios, crearticulo.productos, crearticulo.categorias,
  crearticulo.tags, crearticulo.publicaciones to authenticated;
grant insert on crearticulo.fotos, crearticulo.marcas, crearticulo.aprobaciones to authenticated;
grant update on crearticulo.piezas to authenticated;
grant all on all tables in schema crearticulo to service_role;
revoke all on all functions in schema crearticulo from public, anon;
grant execute on all functions in schema crearticulo to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime para el avance en vivo
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table crearticulo.ejecuciones, crearticulo.pasos_agente, crearticulo.marcas;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage: fotos del dueño en un bucket propio, separado de los del portal.
-- La ruta empieza con el id del negocio:
--   crearticulo-fotos/<negocio_id>/<producto_id>/<archivo>
-- Hasta 10 MB; JPG, PNG y HEIC.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'crearticulo-fotos', 'crearticulo-fotos', false, 10485760,
  array['image/jpeg', 'image/png', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

-- La ruta se revisa antes de convertirla en uuid, para que las políticas nunca
-- fallen con archivos de otros buckets del portal.
create or replace function crearticulo.es_dueno_de_ruta(p_ruta text)
returns boolean
language plpgsql
stable
security definer
set search_path = crearticulo, public
as $$
declare
  carpeta text := split_part(p_ruta, '/', 1);
begin
  if carpeta !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return crearticulo.es_dueno(carpeta::uuid);
end;
$$;
revoke all on function crearticulo.es_dueno_de_ruta(text) from public, anon;
grant execute on function crearticulo.es_dueno_de_ruta(text) to authenticated, service_role;

create policy crearticulo_fotos_ver on storage.objects for select to authenticated
  using (case when bucket_id = 'crearticulo-fotos' then crearticulo.es_dueno_de_ruta(name) else false end);
create policy crearticulo_fotos_subir on storage.objects for insert to authenticated
  with check (case when bucket_id = 'crearticulo-fotos' then crearticulo.es_dueno_de_ruta(name) else false end);
