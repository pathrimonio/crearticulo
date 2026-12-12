-- La migración de Crearticulo no crea ni cambia nada del portal (schema public).
do $$
declare
  tablas int;
  funciones int;
begin
  select count(*) into tablas from pg_tables where schemaname = 'public';
  if tablas <> 1 then
    raise exception 'FALLA: la migración creó tablas en public (hay %)', tablas;
  end if;
  select count(*) into funciones from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public';
  if funciones <> 0 then
    raise exception 'FALLA: la migración creó funciones en public (hay %)', funciones;
  end if;
  if not has_table_privilege('anon', 'public.portal_sentinela', 'select') then
    raise exception 'FALLA: la migración quitó permisos del portal a anon';
  end if;
  if has_table_privilege('service_role', 'public.portal_sentinela', 'insert') then
    raise exception 'FALLA: la migración dio permisos nuevos sobre tablas del portal';
  end if;
  if (select count(*) from pg_tables where schemaname = 'crearticulo') <> 23 then
    raise exception 'FALLA: se esperaban 23 tablas en crearticulo';
  end if;
  if exists (select 1 from pg_tables where schemaname = 'crearticulo' and not rowsecurity) then
    raise exception 'FALLA: hay tablas de crearticulo sin RLS';
  end if;
  if has_schema_privilege('anon', 'crearticulo', 'usage') then
    raise exception 'FALLA: anon puede entrar al schema crearticulo';
  end if;
end;
$$;
