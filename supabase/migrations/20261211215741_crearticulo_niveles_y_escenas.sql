-- Nivel de detalle y escenas con IA.
--
-- El dueño elige un nivel de detalle para su negocio: con él, las fichas se
-- escriben con un modelo de Gemini más simple o más avanzado, y las escenas
-- se generan con un modelo de imagen más barato o de más calidad. El nivel
-- vale para lo que se genere desde que se cambia.
--
-- Una escena es una imagen nueva hecha por un modelo de imagen de Gemini: el
-- producto del dueño puesto en un ambiente de su marca y su rubro. Cada
-- producto tiene un tope de 3 escenas, porque cada una cuesta. Las escribe
-- solo la función crearticulo-escenas (service_role); el dueño las ve.
alter table crearticulo.negocios
  add column nivel_detalle text not null default 'detallado'
  check (nivel_detalle in ('rapido', 'detallado', 'maximo'));

comment on column crearticulo.negocios.nivel_detalle is
  'rapido, detallado o maximo: qué modelos de Gemini escriben las fichas y generan las escenas';

create table crearticulo.escenas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  producto_id uuid not null references crearticulo.productos (id) on delete cascade,
  estado text not null default 'generando' check (estado in ('generando', 'lista', 'fallida')),
  ruta text check (ruta is null or ruta ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/escena-[0-9a-f-]{36}\.(png|jpg)$'),
  idea text check (idea is null or char_length(idea) <= 300),
  nivel text not null check (nivel in ('rapido', 'detallado', 'maximo')),
  modelo text not null check (modelo ~ '^[A-Za-z0-9._-]+$'),
  costo_usd numeric(8, 4) not null default 0 check (costo_usd >= 0),
  error text check (error is null or char_length(error) <= 300),
  created_at timestamptz not null default now(),
  check (estado <> 'lista' or ruta is not null)
);

comment on table crearticulo.escenas is
  'Imágenes nuevas del producto en un ambiente de la marca, generadas con un modelo de imagen de Gemini; tope de 3 por producto';
comment on column crearticulo.escenas.costo_usd is
  'Lo que costó generarla según el precio publicado del modelo, en dólares';

create index escenas_producto_idx on crearticulo.escenas (producto_id, created_at);
create index escenas_negocio_idx on crearticulo.escenas (negocio_id);

create or replace function crearticulo.revisar_escena()
returns trigger
language plpgsql
set search_path = crearticulo, public
as $$
begin
  if not exists (
    select 1 from crearticulo.productos p where p.id = new.producto_id and p.negocio_id = new.negocio_id
  ) then
    raise exception 'El producto no es de este negocio' using errcode = 'check_violation';
  end if;
  -- Dos pedidos a la vez no pueden pasar el tope.
  perform pg_advisory_xact_lock(hashtext('crearticulo.escenas:' || new.producto_id::text));
  if (select count(*) from crearticulo.escenas e
      where e.producto_id = new.producto_id and e.estado <> 'fallida') >= 3 then
    raise exception 'Este producto ya tiene 3 escenas' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function crearticulo.revisar_escena() from public, anon, authenticated;

create trigger escenas_revisar before insert on crearticulo.escenas
  for each row execute function crearticulo.revisar_escena();

alter table crearticulo.escenas enable row level security;

create policy escenas_ver on crearticulo.escenas for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());

revoke all on crearticulo.escenas from anon, public;
grant select on crearticulo.escenas to authenticated;
grant all on crearticulo.escenas to service_role;
