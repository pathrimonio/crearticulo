-- Niveles de detalle y escenas con IA: el nivel vale por negocio y la dueña lo
-- cambia; las escenas las escribe solo la cuenta de servicio, con un tope de
-- 3 por producto (las fallidas no cuentan); la dueña ve las suyas y otra no.
begin;

insert into auth.users (id, email) values
  ('88888888-8888-8888-8888-888888888881', 'lia@ejemplo.pe'),
  ('88888888-8888-8888-8888-888888888882', 'otra3@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('88888888-8888-8888-8888-888888888881'), ('88888888-8888-8888-8888-888888888882');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('eeeeeeee-0000-0000-0000-000000000001', '88888888-8888-8888-8888-888888888881', 'Café Lía', 'Café de altura', 'Cafetería');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('eeeeeeee-0000-0000-0000-000000000009', '88888888-8888-8888-8888-888888888882', 'Otro', 'Otro', 'Otro');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('eeeeeeee-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 'Café molido');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('eeeeeeee-0000-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-000000000009', 'Ajeno');

do $$
begin
  if (select nivel_detalle from crearticulo.negocios where id = 'eeeeeeee-0000-0000-0000-000000000001') <> 'detallado' then
    raise exception 'FALLA: el nivel por defecto no es detallado';
  end if;
end;
$$;

do $$
begin
  update crearticulo.negocios set nivel_detalle = 'turbo' where id = 'eeeeeeee-0000-0000-0000-000000000001';
  raise exception 'FALLA: se aceptó un nivel que no existe';
exception when check_violation then null;
end;
$$;

-- Lo que guarda la función de escenas.
insert into crearticulo.escenas (negocio_id, producto_id, nivel, modelo, estado)
values ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002', 'detallado', 'gemini-3.1-flash-image', 'fallida');
insert into crearticulo.escenas (negocio_id, producto_id, nivel, modelo, estado, ruta, costo_usd)
select 'eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002', 'detallado', 'gemini-3.1-flash-image', 'lista',
       'eeeeeeee-0000-0000-0000-000000000001/eeeeeeee-0000-0000-0000-000000000002/escena-' || gen_random_uuid() || '.png', 0.067
from generate_series(1, 3);

do $$
begin
  insert into crearticulo.escenas (negocio_id, producto_id, nivel, modelo)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002', 'detallado', 'gemini-3.1-flash-image');
  raise exception 'FALLA: se aceptó una cuarta escena';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.escenas (negocio_id, producto_id, nivel, modelo)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 'detallado', 'gemini-3.1-flash-image');
  raise exception 'FALLA: se aceptó una escena de un producto de otro negocio';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.escenas (negocio_id, producto_id, nivel, modelo, estado)
  values ('eeeeeeee-0000-0000-0000-000000000009', 'eeeeeeee-0000-0000-0000-000000000003', 'detallado', 'gemini-3.1-flash-image', 'lista');
  raise exception 'FALLA: se aceptó una escena lista sin imagen';
exception when check_violation then null;
end;
$$;

-- Dirección de fotografía: la revisión de fidelidad, la escena de referencia
-- y el estilo del catálogo guardado con la marca.
do $$
declare
  primera uuid;
begin
  select id into primera from crearticulo.escenas where estado = 'lista' order by created_at limit 1;
  update crearticulo.escenas set fiel = false, aviso = 'Revisa esta imagen antes de usarla: la tapa salió gris.'
  where id = primera;
  update crearticulo.escenas set fiel = true, estilo_de = primera
  where estado = 'lista' and id <> primera;
  if (select count(*) from crearticulo.escenas where estilo_de = primera) <> 2 then
    raise exception 'FALLA: no se guardó la escena de referencia';
  end if;
  begin
    update crearticulo.escenas set aviso = repeat('a', 301) where id = primera;
    raise exception 'FALLA: se aceptó un aviso de más de 300 letras';
  exception when check_violation then null;
  end;
end;
$$;

insert into crearticulo.marcas (negocio_id, version, estado, paleta, tipografias, tono_voz, estilo, origen)
select 'eeeeeeee-0000-0000-0000-000000000001', 1, 'aprobada',
       '[{"rol":"primario","hex":"#6B3E26"},{"rol":"secundario","hex":"#D9B38C"},{"rol":"acento","hex":"#2F5D50"},{"rol":"fondo","hex":"#FAF6F0"}]'::jsonb, '{}'::jsonb, 'cercano', 'cálido', 'agente'
where not exists (select 1 from crearticulo.marcas where negocio_id = 'eeeeeeee-0000-0000-0000-000000000001');

do $$
begin
  update crearticulo.marcas set estilo_fotografico = '{"fondo":"gris cálido","fotos":2}'::jsonb
  where negocio_id = 'eeeeeeee-0000-0000-0000-000000000001';
  begin
    update crearticulo.marcas set estilo_fotografico = '["no"]'::jsonb
    where negocio_id = 'eeeeeeee-0000-0000-0000-000000000001';
    raise exception 'FALLA: se aceptó un estilo fotográfico que no es un objeto';
  exception when check_violation then null;
  end;
end;
$$;

-- La dueña ve las suyas y cambia su nivel.
set local role authenticated;
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888881', true);
do $$
begin
  if (select count(*) from crearticulo.escenas) <> 4 then
    raise exception 'FALLA: la dueña no ve sus 4 escenas';
  end if;
  update crearticulo.negocios set nivel_detalle = 'maximo' where id = 'eeeeeeee-0000-0000-0000-000000000001';
  if (select nivel_detalle from crearticulo.negocios where id = 'eeeeeeee-0000-0000-0000-000000000001') <> 'maximo' then
    raise exception 'FALLA: la dueña no pudo cambiar su nivel';
  end if;
end;
$$;

-- No puede crear ni borrar escenas por su cuenta: eso lo hace la función.
do $$
begin
  insert into crearticulo.escenas (negocio_id, producto_id, nivel, modelo)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002', 'detallado', 'gemini-3.1-flash-image');
  raise exception 'FALLA: la dueña creó una escena';
exception when insufficient_privilege then null;
end;
$$;

do $$
begin
  delete from crearticulo.escenas;
  raise exception 'FALLA: la dueña borró escenas';
exception when insufficient_privilege then null;
end;
$$;

-- Otra dueña no ve las escenas ajenas.
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888882', true);
do $$
begin
  if (select count(*) from crearticulo.escenas) <> 0 then
    raise exception 'FALLA: otra dueña ve escenas ajenas';
  end if;
end;
$$;

rollback;
