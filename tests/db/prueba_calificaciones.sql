-- US-CRE-22: cada dueño califica sus piezas y solo ve sus notas; los promedios
-- del rubro salen sin las notas propias y solo con 3 negocios o más.
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'uno@ejemplo.pe'),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'dos@ejemplo.pe'),
  ('aaaaaaaa-1111-0000-0000-000000000003', 'tres@ejemplo.pe'),
  ('aaaaaaaa-1111-0000-0000-000000000004', 'cuatro@ejemplo.pe'),
  ('aaaaaaaa-1111-0000-0000-000000000005', 'cinco@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('aaaaaaaa-1111-0000-0000-000000000001'), ('aaaaaaaa-1111-0000-0000-000000000002'),
  ('aaaaaaaa-1111-0000-0000-000000000003'), ('aaaaaaaa-1111-0000-0000-000000000004'),
  ('aaaaaaaa-1111-0000-0000-000000000005');
-- Cuatro negocios de tecnología (escritos de distintas formas) y una panadería.
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro) values
  ('bbbbbbbb-1111-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', 'Tienda Uno', 'Computadoras', 'Tecnología'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000002', 'Tienda Dos', 'Laptops', 'tecnologia'),
  ('bbbbbbbb-1111-0000-0000-000000000003', 'aaaaaaaa-1111-0000-0000-000000000003', 'Tienda Tres', 'Celulares', '  TECNOLOGÍA '),
  ('bbbbbbbb-1111-0000-0000-000000000004', 'aaaaaaaa-1111-0000-0000-000000000004', 'Tienda Cuatro', 'Placas', 'Tecnología'),
  ('bbbbbbbb-1111-0000-0000-000000000005', 'aaaaaaaa-1111-0000-0000-000000000005', 'Pan de Ana', 'Pan', 'Panadería');
insert into crearticulo.productos (id, negocio_id, nombre) values
  ('cccccccc-1111-0000-0000-000000000001', 'bbbbbbbb-1111-0000-0000-000000000001', 'Kit básico'),
  ('cccccccc-1111-0000-0000-000000000002', 'bbbbbbbb-1111-0000-0000-000000000002', 'Laptop 14'),
  ('cccccccc-1111-0000-0000-000000000005', 'bbbbbbbb-1111-0000-0000-000000000005', 'Pan de yema');

-- Cada dueño califica lo suyo.
set local role authenticated;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000001', true);
insert into crearticulo.calificaciones_de_pieza (negocio_id, producto_id, formato, estructura, puntaje, rubro_clave)
values ('bbbbbbbb-1111-0000-0000-000000000001', 'cccccccc-1111-0000-0000-000000000001', 'wa-catalogo', 'oferta', 5, 'panaderia');

do $$
begin
  if (select rubro_clave from crearticulo.calificaciones_de_pieza) <> 'tecnologia' then
    raise exception 'FALLA: el rubro no salió del negocio';
  end if;
  -- La misma pieza, formato y estructura se vuelve a calificar en la misma fila.
  insert into crearticulo.calificaciones_de_pieza (negocio_id, producto_id, formato, estructura, puntaje)
  values ('bbbbbbbb-1111-0000-0000-000000000001', 'cccccccc-1111-0000-0000-000000000001', 'wa-catalogo', 'oferta', 4)
  on conflict (negocio_id, pieza, formato, estructura) do update set puntaje = excluded.puntaje;
  if (select count(*) from crearticulo.calificaciones_de_pieza) <> 1
     or (select puntaje from crearticulo.calificaciones_de_pieza) <> 4 then
    raise exception 'FALLA: volver a calificar no cambió la misma nota';
  end if;
  -- Una nota del catálogo entero, sin producto.
  insert into crearticulo.calificaciones_de_pieza (negocio_id, formato, estructura, puntaje)
  values ('bbbbbbbb-1111-0000-0000-000000000001', 'fb-portada', 'vibrante', 3);
end;
$$;

do $$
begin
  insert into crearticulo.calificaciones_de_pieza (negocio_id, formato, estructura, puntaje)
  values ('bbbbbbbb-1111-0000-0000-000000000001', 'wa-catalogo', 'oferta', 6);
  raise exception 'FALLA: se aceptó un puntaje de 6';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.calificaciones_de_pieza (negocio_id, formato, estructura, puntaje)
  values ('bbbbbbbb-1111-0000-0000-000000000001', 'wa-catalogo', 'minimalista', 4);
  raise exception 'FALLA: se aceptó una estructura que no existe';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.calificaciones_de_pieza (negocio_id, producto_id, formato, estructura, puntaje)
  values ('bbbbbbbb-1111-0000-0000-000000000001', 'cccccccc-1111-0000-0000-000000000002', 'wa-catalogo', 'oferta', 5);
  raise exception 'FALLA: se aceptó un producto de otro negocio';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.calificaciones_de_pieza (negocio_id, formato, estructura, puntaje)
  values ('bbbbbbbb-1111-0000-0000-000000000002', 'wa-catalogo', 'oferta', 1);
  raise exception 'FALLA: un dueño calificó por otro negocio';
exception when insufficient_privilege then null;
end;
$$;

-- Con notas de un solo negocio, el rubro todavía no responde nada.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000004', true);
do $$
begin
  if exists (select 1 from crearticulo.estructuras_del_rubro('bbbbbbbb-1111-0000-0000-000000000004')) then
    raise exception 'FALLA: el rubro mostró las notas de un solo negocio';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000002', true);
insert into crearticulo.calificaciones_de_pieza (negocio_id, producto_id, formato, estructura, puntaje)
values ('bbbbbbbb-1111-0000-0000-000000000002', 'cccccccc-1111-0000-0000-000000000002', 'wa-catalogo', 'oferta', 5);
insert into crearticulo.calificaciones_de_pieza (negocio_id, producto_id, formato, estructura, puntaje)
values ('bbbbbbbb-1111-0000-0000-000000000002', 'cccccccc-1111-0000-0000-000000000002', 'wa-catalogo', 'editorial', 2);

do $$
begin
  -- Solo ve sus dos notas, no las de la Tienda Uno.
  if (select count(*) from crearticulo.calificaciones_de_pieza) <> 2 then
    raise exception 'FALLA: un dueño ve notas de otro negocio';
  end if;
  update crearticulo.calificaciones_de_pieza set puntaje = 1 where negocio_id = 'bbbbbbbb-1111-0000-0000-000000000001';
  delete from crearticulo.calificaciones_de_pieza where negocio_id = 'bbbbbbbb-1111-0000-0000-000000000001';
end;
$$;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000003', true);
insert into crearticulo.calificaciones_de_pieza (negocio_id, formato, estructura, puntaje)
values ('bbbbbbbb-1111-0000-0000-000000000003', 'wa-catalogo', 'oferta', 3);

-- Otro rubro no se mezcla.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000005', true);
insert into crearticulo.calificaciones_de_pieza (negocio_id, producto_id, formato, estructura, puntaje)
values ('bbbbbbbb-1111-0000-0000-000000000005', 'cccccccc-1111-0000-0000-000000000005', 'wa-catalogo', 'oferta', 1);

-- La Tienda Cuatro no calificó nada y ve el promedio de las otras 3 tiendas.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000004', true);
do $$
declare
  fila record;
begin
  select * into fila from crearticulo.estructuras_del_rubro('bbbbbbbb-1111-0000-0000-000000000004') where formato = 'wa-catalogo' and estructura = 'oferta';
  if fila is null or fila.promedio <> 4.0 or fila.votos <> 3 then
    raise exception 'FALLA: el promedio del rubro no cuadra (%)', fila;
  end if;
  -- La editorial solo tiene la nota de un negocio: no sale.
  if exists (select 1 from crearticulo.estructuras_del_rubro('bbbbbbbb-1111-0000-0000-000000000004') where estructura = 'editorial') then
    raise exception 'FALLA: salió un promedio con un solo negocio';
  end if;
  begin
    perform * from crearticulo.estructuras_del_rubro('bbbbbbbb-1111-0000-0000-000000000001');
    raise exception 'FALLA: un dueño pidió los promedios por otro negocio';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- La Tienda Uno ya no cuenta sus propias notas: quedan 2 negocios y no sale nada.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-0000-0000-000000000001', true);
do $$
begin
  if exists (select 1 from crearticulo.estructuras_del_rubro('bbbbbbbb-1111-0000-0000-000000000001')) then
    raise exception 'FALLA: el promedio del rubro contó las notas del mismo negocio';
  end if;
end;
$$;

reset role;

do $$
begin
  if has_table_privilege('anon', 'crearticulo.calificaciones_de_pieza', 'select') then
    raise exception 'FALLA: anon puede leer las calificaciones';
  end if;
  if has_function_privilege('anon', 'crearticulo.estructuras_del_rubro(uuid)', 'execute') then
    raise exception 'FALLA: anon puede pedir los promedios del rubro';
  end if;
end;
$$;

rollback;
