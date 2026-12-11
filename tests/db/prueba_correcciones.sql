-- Correcciones de imagen: las guarda la cuenta de servicio (el coordinador)
-- con la sección y el tipo del producto; la dueña ve las suyas, no puede
-- escribirlas ni cambiarlas, y otra dueña no las ve.
begin;

insert into auth.users (id, email) values
  ('99999999-9999-9999-9999-999999999991', 'mara@ejemplo.pe'),
  ('99999999-9999-9999-9999-999999999992', 'otra2@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('99999999-9999-9999-9999-999999999991'), ('99999999-9999-9999-9999-999999999992');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('ffffffff-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999991', 'Dulces Mara', 'Tortas por encargo', 'Pastelería');
insert into crearticulo.categorias (id, negocio_id, nombre)
values ('ffffffff-0000-0000-0000-000000000002', 'ffffffff-0000-0000-0000-000000000001', 'Tortas');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('ffffffff-0000-0000-0000-000000000003', 'ffffffff-0000-0000-0000-000000000001', 'Torta de chocolate');

-- Lo que guarda el coordinador.
insert into crearticulo.correcciones_imagen (negocio_id, producto_id, categoria_id, tipo_oferta, clase, comentario, composicion)
values ('ffffffff-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-000000000003', 'ffffffff-0000-0000-0000-000000000002',
        'producto', 'otra', 'Con fondo más claro', '{"origen":"agente","fondo":"primario"}');

do $$
begin
  insert into crearticulo.correcciones_imagen (negocio_id, clase) values ('ffffffff-0000-0000-0000-000000000001', 'otra');
  raise exception 'FALLA: se aceptó pedir otra sin comentario';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.correcciones_imagen (negocio_id, clase) values ('ffffffff-0000-0000-0000-000000000001', 'borrada');
  raise exception 'FALLA: se aceptó una clase de corrección que no existe';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.correcciones_imagen (negocio_id, clase, composicion) values ('ffffffff-0000-0000-0000-000000000001', 'aprobada', '[]');
  raise exception 'FALLA: se aceptó una composición que no es un objeto';
exception when check_violation then null;
end;
$$;

-- La dueña ve su corrección.
set local role authenticated;
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999991', true);
do $$
begin
  if (select comentario from crearticulo.correcciones_imagen where categoria_id = 'ffffffff-0000-0000-0000-000000000002')
     is distinct from 'Con fondo más claro' then
    raise exception 'FALLA: la dueña no ve su corrección';
  end if;
end;
$$;

-- No puede escribirlas ni cambiarlas por su cuenta: eso lo hace el coordinador.
do $$
begin
  insert into crearticulo.correcciones_imagen (negocio_id, clase) values ('ffffffff-0000-0000-0000-000000000001', 'aprobada');
  raise exception 'FALLA: la dueña guardó una corrección directamente';
exception when insufficient_privilege then null;
end;
$$;

do $$
begin
  update crearticulo.correcciones_imagen set comentario = 'otro';
  raise exception 'FALLA: la dueña cambió una corrección';
exception when insufficient_privilege then null;
end;
$$;

-- Otra dueña no ve las correcciones ajenas.
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999992', true);
do $$
begin
  if exists (select 1 from crearticulo.correcciones_imagen) then
    raise exception 'FALLA: otra dueña ve correcciones ajenas';
  end if;
end;
$$;

reset role;

-- Si se borra la sección, la corrección se queda con su tipo de producto.
delete from crearticulo.categorias where id = 'ffffffff-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from crearticulo.correcciones_imagen where categoria_id is null and tipo_oferta = 'producto') <> 1 then
    raise exception 'FALLA: la corrección se perdió al borrar la sección';
  end if;
end;
$$;

rollback;
