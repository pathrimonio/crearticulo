-- Un negocio puede ofrecer productos y servicios (columna productos.tipo).
begin;

insert into auth.users (id, email) values ('44444444-4444-4444-4444-444444444444', 'carla@ejemplo.pe');
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);
insert into crearticulo.perfiles (usuario_id) values ('44444444-4444-4444-4444-444444444444');
insert into crearticulo.negocios (id, nombre, frase, rubro)
values ('cccccccc-0000-0000-0000-000000000001', 'Uñas Carla', 'Manicure a domicilio en Lima', 'Belleza');

insert into crearticulo.productos (negocio_id, nombre, precio)
values ('cccccccc-0000-0000-0000-000000000001', 'Esmalte en gel', 30);
insert into crearticulo.productos (negocio_id, tipo, nombre, precio)
values ('cccccccc-0000-0000-0000-000000000001', 'servicio', 'Manicure a domicilio', 50);

do $$
begin
  if (select tipo from crearticulo.productos where nombre = 'Esmalte en gel') <> 'producto' then
    raise exception 'FALLA: sin tipo, la fila debería quedar como producto';
  end if;
  if (select tipo from crearticulo.productos where nombre = 'Manicure a domicilio') <> 'servicio' then
    raise exception 'FALLA: no se guardó el servicio';
  end if;
end;
$$;

do $$
begin
  insert into crearticulo.productos (negocio_id, tipo, nombre)
  values ('cccccccc-0000-0000-0000-000000000001', 'alquiler', 'Algo raro');
  raise exception 'FALLA: se aceptó un tipo que no es producto ni servicio';
exception when check_violation then null;
end;
$$;

rollback;
