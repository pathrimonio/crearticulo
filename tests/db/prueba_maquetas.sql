-- Las maquetas de flyer de un rubro salen sin las propias, solo con 3 negocios
-- o más, y sin nada que no sea estructura. La insignia del producto es corta.
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-2222-0000-0000-000000000001', 'm1@ejemplo.pe'),
  ('aaaaaaaa-2222-0000-0000-000000000002', 'm2@ejemplo.pe'),
  ('aaaaaaaa-2222-0000-0000-000000000003', 'm3@ejemplo.pe'),
  ('aaaaaaaa-2222-0000-0000-000000000004', 'm4@ejemplo.pe'),
  ('aaaaaaaa-2222-0000-0000-000000000005', 'm5@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('aaaaaaaa-2222-0000-0000-000000000001'), ('aaaaaaaa-2222-0000-0000-000000000002'),
  ('aaaaaaaa-2222-0000-0000-000000000003'), ('aaaaaaaa-2222-0000-0000-000000000004'),
  ('aaaaaaaa-2222-0000-0000-000000000005');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro) values
  ('bbbbbbbb-2222-0000-0000-000000000001', 'aaaaaaaa-2222-0000-0000-000000000001', 'Dulce Uno', 'Tortas', 'Repostería'),
  ('bbbbbbbb-2222-0000-0000-000000000002', 'aaaaaaaa-2222-0000-0000-000000000002', 'Dulce Dos', 'Postres', 'reposteria'),
  ('bbbbbbbb-2222-0000-0000-000000000003', 'aaaaaaaa-2222-0000-0000-000000000003', 'Dulce Tres', 'Cupcakes', 'REPOSTERÍA'),
  ('bbbbbbbb-2222-0000-0000-000000000004', 'aaaaaaaa-2222-0000-0000-000000000004', 'Dulce Cuatro', 'Galletas', 'Repostería'),
  ('bbbbbbbb-2222-0000-0000-000000000005', 'aaaaaaaa-2222-0000-0000-000000000005', 'Taller Cinco', 'Autos', 'Mecánica');
insert into crearticulo.productos (id, negocio_id, nombre) values
  ('cccccccc-2222-0000-0000-000000000001', 'bbbbbbbb-2222-0000-0000-000000000001', 'Torta de chocolate');

set local role authenticated;

-- La insignia: el dueño la pone en su producto, corta.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000001', true);
update crearticulo.productos set insignia = 'Nuevo', orden = 3 where id = 'cccccccc-2222-0000-0000-000000000001';
do $$
begin
  if (select insignia from crearticulo.productos where id = 'cccccccc-2222-0000-0000-000000000001') <> 'Nuevo' then
    raise exception 'FALLA: el dueño no pudo poner la insignia';
  end if;
  begin
    update crearticulo.productos set insignia = repeat('x', 25) where id = 'cccccccc-2222-0000-0000-000000000001';
    raise exception 'FALLA: se aceptó una insignia de 25 letras';
  exception when check_violation then null;
  end;
end;
$$;

-- Tres negocios guardan la misma maqueta (con texto de más que no se guarda) y uno otra.
insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values
  ('bbbbbbbb-2222-0000-0000-000000000001', '{"plantilla":"vitrina","fondo":{"tono":"claro","estilo":"radial"},"precio":"estallido","descripcion":"Tienda Uno, Jr. Lima 123","texto":"Llama al 999"}');
insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values
  ('bbbbbbbb-2222-0000-0000-000000000001', '{"plantilla":"vitrina","fondo":{"tono":"claro","estilo":"radial"},"precio":"estallido"}')
  on conflict (negocio_id, firma) do update set updated_at = now();

do $$
begin
  if (select count(*) from crearticulo.maquetas_de_flyer) <> 1 then
    raise exception 'FALLA: la misma maqueta se guardó dos veces';
  end if;
  if (select receta ? 'descripcion' or receta ? 'texto' from crearticulo.maquetas_de_flyer) then
    raise exception 'FALLA: la maqueta guardó texto que no es estructura';
  end if;
  if (select rubro_clave from crearticulo.maquetas_de_flyer) <> 'reposteria' then
    raise exception 'FALLA: el rubro no salió del negocio';
  end if;
  begin
    insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values ('bbbbbbbb-2222-0000-0000-000000000001', '{"plantilla":"otra"}');
    raise exception 'FALLA: se aceptó una plantilla que no existe';
  exception when check_violation then null;
  end;
  begin
    insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values ('bbbbbbbb-2222-0000-0000-000000000002', '{"plantilla":"limpio"}');
    raise exception 'FALLA: un dueño guardó una maqueta por otro negocio';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000002', true);
insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values
  ('bbbbbbbb-2222-0000-0000-000000000002', '{"plantilla":"vitrina","fondo":{"tono":"claro","estilo":"radial"},"precio":"estallido"}');

-- Con maquetas de 2 negocios todavía no sale nada.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000004', true);
do $$
begin
  if exists (select 1 from crearticulo.maquetas_del_rubro('bbbbbbbb-2222-0000-0000-000000000004')) then
    raise exception 'FALLA: salieron maquetas con solo 2 negocios';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000003', true);
insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values
  ('bbbbbbbb-2222-0000-0000-000000000003', '{"plantilla":"vitrina","fondo":{"tono":"claro","estilo":"radial"},"precio":"estallido"}'),
  ('bbbbbbbb-2222-0000-0000-000000000003', '{"plantilla":"limpio","fondo":{"tono":"claro","estilo":"solido"},"precio":"texto"}');
do $$
begin
  if (select count(*) from crearticulo.maquetas_de_flyer) <> 2 then
    raise exception 'FALLA: un dueño ve maquetas de otro negocio';
  end if;
end;
$$;

-- Otro rubro no se mezcla.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000005', true);
insert into crearticulo.maquetas_de_flyer (negocio_id, receta) values
  ('bbbbbbbb-2222-0000-0000-000000000005', '{"plantilla":"banda","fondo":{"tono":"oscuro","estilo":"solido"}}');

-- Dulce Cuatro no guardó nada y ve las de los otros 3, la más usada primero.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000004', true);
do $$
declare
  total int;
  primera record;
begin
  select count(*) into total from crearticulo.maquetas_del_rubro('bbbbbbbb-2222-0000-0000-000000000004');
  if total <> 2 then
    raise exception 'FALLA: el rubro no dio 2 maquetas (%)', total;
  end if;
  select * into primera from crearticulo.maquetas_del_rubro('bbbbbbbb-2222-0000-0000-000000000004') limit 1;
  if primera.negocios <> 3 or primera.receta->>'plantilla' <> 'vitrina' then
    raise exception 'FALLA: la maqueta más usada no salió primero (%)', primera;
  end if;
  if exists (select 1 from crearticulo.maquetas_del_rubro('bbbbbbbb-2222-0000-0000-000000000004') m where m.receta->>'plantilla' = 'banda') then
    raise exception 'FALLA: salió una maqueta de otro rubro';
  end if;
  begin
    perform * from crearticulo.maquetas_del_rubro('bbbbbbbb-2222-0000-0000-000000000001');
    raise exception 'FALLA: un dueño pidió las maquetas por otro negocio';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Dulce Uno no cuenta las suyas: quedan 2 negocios y no sale nada.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-2222-0000-0000-000000000001', true);
do $$
begin
  if exists (select 1 from crearticulo.maquetas_del_rubro('bbbbbbbb-2222-0000-0000-000000000001')) then
    raise exception 'FALLA: las maquetas del rubro contaron las del mismo negocio';
  end if;
end;
$$;

reset role;

do $$
begin
  if has_table_privilege('anon', 'crearticulo.maquetas_de_flyer', 'select') then
    raise exception 'FALLA: anon puede leer las maquetas';
  end if;
  if has_table_privilege('authenticated', 'crearticulo.inspiraciones_web', 'select') or has_table_privilege('anon', 'crearticulo.inspiraciones_web', 'select') then
    raise exception 'FALLA: la app puede leer la tabla de inspiraciones sin pasar por la función';
  end if;
  if has_function_privilege('anon', 'crearticulo.maquetas_del_rubro(uuid)', 'execute') then
    raise exception 'FALLA: anon puede pedir las maquetas del rubro';
  end if;
end;
$$;

rollback;
