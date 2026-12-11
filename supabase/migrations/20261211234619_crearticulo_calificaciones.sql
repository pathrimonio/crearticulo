-- US-CRE-22: qué tan convincente le parece al dueño cada pieza para vender.
--
-- Cada pieza por plataforma (el post de Instagram, la publicación de Google,
-- el artículo del catálogo de WhatsApp, etc.) sale con una de 3 estructuras:
-- oferta, vibrante o editorial. El dueño la califica de 1 a 5 y la app usa sus
-- notas para elegir con qué estructura arma sus próximas piezas.
--
-- Las notas también ayudan a otros negocios del mismo rubro, pero solo como
-- promedios: estructuras_del_rubro() junta las notas por formato y estructura,
-- deja fuera las del negocio que pregunta y solo responde cuando hay notas de
-- al menos 3 negocios distintos, para que nadie pueda leer las de otro.
create table crearticulo.calificaciones_de_pieza (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  -- Vacío: una pieza del catálogo entero, como la portada o el carrusel.
  producto_id uuid references crearticulo.productos (id) on delete cascade,
  pieza text generated always as (coalesce(producto_id::text, 'catalogo')) stored,
  formato text not null check (formato ~ '^[a-z]+(-[a-z]+)*$' and char_length(formato) <= 30),
  estructura text not null check (estructura in ('oferta', 'vibrante', 'editorial')),
  puntaje smallint not null check (puntaje between 1 and 5),
  -- El rubro del negocio, en minúsculas y sin tildes. Lo pone el disparador.
  rubro_clave text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (negocio_id, pieza, formato, estructura)
);

create index calificaciones_de_pieza_rubro_idx on crearticulo.calificaciones_de_pieza (rubro_clave, formato, estructura);
create index calificaciones_de_pieza_producto_idx on crearticulo.calificaciones_de_pieza (producto_id);

comment on table crearticulo.calificaciones_de_pieza is
  'Qué tan convincente le parece al dueño cada pieza por plataforma, de 1 a 5, por formato y estructura';

create or replace function crearticulo.clave_de_rubro(p_rubro text)
returns text
language sql
immutable
set search_path = crearticulo, public
as $$
  select lower(translate(
    btrim(regexp_replace(coalesce(p_rubro, ''), '\s+', ' ', 'g')),
    'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑáàäâéèëêíìïîóòöôúùüûñ',
    'AAAAEEEEIIIIOOOOUUUUNaaaaeeeeiiiioooouuuun'
  ));
$$;

-- El rubro sale del negocio, no de lo que mande la app, y el producto tiene
-- que ser del mismo negocio.
create or replace function crearticulo.completar_calificacion()
returns trigger
language plpgsql
security definer
set search_path = crearticulo, public
as $$
begin
  select crearticulo.clave_de_rubro(n.rubro) into new.rubro_clave
  from crearticulo.negocios n where n.id = new.negocio_id;
  if new.producto_id is not null and not exists (
    select 1 from crearticulo.productos p where p.id = new.producto_id and p.negocio_id = new.negocio_id
  ) then
    raise exception 'El producto no es de este negocio' using errcode = 'check_violation';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger calificaciones_de_pieza_completar
before insert or update on crearticulo.calificaciones_de_pieza
for each row execute function crearticulo.completar_calificacion();

alter table crearticulo.calificaciones_de_pieza enable row level security;

-- Cada dueño ve, pone, cambia y borra solo las notas de su negocio.
create policy calificaciones_de_pieza_ver on crearticulo.calificaciones_de_pieza for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy calificaciones_de_pieza_escribir on crearticulo.calificaciones_de_pieza for all to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

revoke all on crearticulo.calificaciones_de_pieza from anon, public;
grant select, insert, update, delete on crearticulo.calificaciones_de_pieza to authenticated;
grant all on crearticulo.calificaciones_de_pieza to service_role;

-- Los promedios del rubro de un negocio, sin sus propias notas. Solo el dueño
-- de ese negocio puede preguntar, y solo salen los grupos con notas de al menos
-- 3 negocios distintos.
create or replace function crearticulo.estructuras_del_rubro(p_negocio uuid)
returns table (formato text, estructura text, promedio numeric, votos integer)
language plpgsql
stable
security definer
set search_path = crearticulo, public
as $$
declare
  v_rubro text;
begin
  if not crearticulo.es_dueno(p_negocio) then
    raise exception 'Solo el dueño del negocio puede ver los promedios de su rubro' using errcode = 'insufficient_privilege';
  end if;
  select crearticulo.clave_de_rubro(n.rubro) into v_rubro from crearticulo.negocios n where n.id = p_negocio;
  if coalesce(v_rubro, '') = '' then
    return;
  end if;
  return query
    select c.formato, c.estructura, round(avg(c.puntaje)::numeric, 1), count(*)::integer
    from crearticulo.calificaciones_de_pieza c
    where c.rubro_clave = v_rubro and c.negocio_id <> p_negocio
    group by c.formato, c.estructura
    having count(distinct c.negocio_id) >= 3;
end;
$$;

revoke all on function crearticulo.estructuras_del_rubro(uuid) from anon, public;
grant execute on function crearticulo.estructuras_del_rubro(uuid) to authenticated;
revoke all on function crearticulo.completar_calificacion() from anon, public;
