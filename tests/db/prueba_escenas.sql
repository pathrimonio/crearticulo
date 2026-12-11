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
