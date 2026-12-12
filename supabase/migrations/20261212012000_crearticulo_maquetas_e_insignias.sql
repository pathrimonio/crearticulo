-- Dos cosas del catálogo y del editor por capas.
--
-- 1. productos.insignia: un aviso corto que el dueño pone en la tarjeta del
--    catálogo, como "Nuevo" u "Oferta". El orden ya se guarda en productos.orden.
--
-- 2. maquetas_de_flyer: la estructura de los flyers que cada negocio descarga
--    (qué plantilla, dónde va el título, el producto y el precio, qué adornos y
--    qué tipo de letra), para sugerírsela a otros negocios del mismo rubro.
--    Solo se guarda la estructura: nunca fotos, textos, logos, colores ni datos.
--    maquetas_del_rubro() deja fuera las del negocio que pregunta y solo
--    responde cuando el rubro tiene maquetas de al menos 3 negocios distintos.
alter table crearticulo.productos
  add column if not exists insignia text check (insignia is null or char_length(insignia) between 1 and 24);

comment on column crearticulo.productos.insignia is 'Un aviso corto en la tarjeta del catálogo, como "Nuevo" u "Oferta"';

create table crearticulo.maquetas_de_flyer (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  -- La receta del flyer (como RecetaDeFlyer, sin descripción): solo estructura.
  receta jsonb not null check (
    jsonb_typeof(receta) = 'object'
    and receta->>'plantilla' in ('vitrina', 'columna', 'banda', 'foto', 'limpio')
    and octet_length(receta::text) <= 3000
  ),
  -- Dos maquetas iguales cuentan como una sola por negocio.
  firma text generated always as (md5(receta::text)) stored,
  -- El rubro del negocio, en minúsculas y sin tildes. Lo pone el disparador.
  rubro_clave text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (negocio_id, firma)
);

create index maquetas_de_flyer_rubro_idx on crearticulo.maquetas_de_flyer (rubro_clave, firma);

comment on table crearticulo.maquetas_de_flyer is
  'La estructura de los flyers que descarga cada negocio, sin fotos, textos, logos ni colores, para sugerirla en su rubro';

-- El rubro sale del negocio, y de la receta solo quedan las claves de estructura.
create or replace function crearticulo.completar_maqueta()
returns trigger
language plpgsql
security definer
set search_path = crearticulo, public
as $$
begin
  select crearticulo.clave_de_rubro(n.rubro) into new.rubro_clave
  from crearticulo.negocios n where n.id = new.negocio_id;
  new.receta := jsonb_strip_nulls(jsonb_build_object(
    'plantilla', new.receta->'plantilla',
    'fondo', new.receta->'fondo',
    'posiciones', coalesce(new.receta->'posiciones', '{}'::jsonb),
    'decoraciones', coalesce(new.receta->'decoraciones', '[]'::jsonb),
    'precio', new.receta->'precio',
    'letras', new.receta->'letras'
  ));
  new.updated_at := now();
  return new;
end;
$$;

create trigger maquetas_de_flyer_completar
before insert or update on crearticulo.maquetas_de_flyer
for each row execute function crearticulo.completar_maqueta();

alter table crearticulo.maquetas_de_flyer enable row level security;

-- Cada dueño ve, guarda y borra solo las maquetas de su negocio.
create policy maquetas_de_flyer_ver on crearticulo.maquetas_de_flyer for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());
create policy maquetas_de_flyer_escribir on crearticulo.maquetas_de_flyer for all to authenticated
  using (crearticulo.es_dueno(negocio_id)) with check (crearticulo.es_dueno(negocio_id));

revoke all on crearticulo.maquetas_de_flyer from anon, public;
grant select, insert, update, delete on crearticulo.maquetas_de_flyer to authenticated;
grant all on crearticulo.maquetas_de_flyer to service_role;

-- Las maquetas del rubro de un negocio, sin las suyas, de la más usada a la
-- menos usada (por cuántos negocios la descargaron). Solo el dueño de ese
-- negocio puede preguntar, y solo responde con maquetas de 3 negocios o más.
create or replace function crearticulo.maquetas_del_rubro(p_negocio uuid)
returns table (receta jsonb, negocios integer)
language plpgsql
stable
security definer
set search_path = crearticulo, public
as $$
declare
  v_rubro text;
begin
  if not crearticulo.es_dueno(p_negocio) then
    raise exception 'Solo el dueño del negocio puede ver las maquetas de su rubro' using errcode = 'insufficient_privilege';
  end if;
  select crearticulo.clave_de_rubro(n.rubro) into v_rubro from crearticulo.negocios n where n.id = p_negocio;
  if coalesce(v_rubro, '') = '' then
    return;
  end if;
  if (select count(distinct m.negocio_id) from crearticulo.maquetas_de_flyer m
      where m.rubro_clave = v_rubro and m.negocio_id <> p_negocio) < 3 then
    return;
  end if;
  return query
    select (array_agg(m.receta order by m.updated_at desc))[1], count(distinct m.negocio_id)::integer
    from crearticulo.maquetas_de_flyer m
    where m.rubro_clave = v_rubro and m.negocio_id <> p_negocio
    group by m.firma
    order by count(distinct m.negocio_id) desc, max(m.updated_at) desc
    limit 6;
end;
$$;

revoke all on function crearticulo.maquetas_del_rubro(uuid) from anon, public;
grant execute on function crearticulo.maquetas_del_rubro(uuid) to authenticated;
revoke all on function crearticulo.completar_maqueta() from anon, public;

-- 3. inspiraciones_web: la estructura de los flyers mejor posicionados en
--    internet para cada rubro (lo que Gemini leyó de los primeros resultados
--    de Tavily), guardada 30 días para no repetir la búsqueda. Solo recetas y
--    el dominio de donde salió cada una: nunca imágenes, textos ni logos.
--    Solo la escribe y la lee la función crearticulo-inspiracion.
create table crearticulo.inspiraciones_web (
  rubro_clave text primary key check (char_length(rubro_clave) between 1 and 80),
  consulta text not null check (char_length(consulta) <= 200),
  inspiraciones jsonb not null default '[]'::jsonb check (jsonb_typeof(inspiraciones) = 'array' and octet_length(inspiraciones::text) <= 20000),
  created_at timestamptz not null default now()
);

comment on table crearticulo.inspiraciones_web is
  'Estructuras (recetas) de los flyers mejor posicionados en internet por rubro, guardadas 30 días; sin imágenes ni textos';

alter table crearticulo.inspiraciones_web enable row level security;
revoke all on crearticulo.inspiraciones_web from anon, authenticated, public;
grant all on crearticulo.inspiraciones_web to service_role;
