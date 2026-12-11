-- Iteración 3: cada pieza guarda su composición, hay plantilla del catálogo,
-- y otro dueño no ve ni decide las piezas ajenas.
begin;

insert into auth.users (id, email) values
  ('55555555-5555-5555-5555-555555555555', 'rosa@ejemplo.pe'),
  ('66666666-6666-6666-6666-666666666666', 'otro@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('55555555-5555-5555-5555-555555555555'), ('66666666-6666-6666-6666-666666666666');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('dddddddd-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555', 'Panes Rosa', 'Pan de masa madre en Surco', 'Panadería');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001', 'Pan de masa madre');

do $$
begin
  if not exists (select 1 from crearticulo.plantillas where id = 'catalogo-producto' and tipo = 'catalogo' and activa) then
    raise exception 'FALLA: falta la plantilla catalogo-producto';
  end if;
end;
$$;

-- La cuenta de servicio (el Diseñador) guarda la pieza con su composición.
insert into crearticulo.piezas (id, negocio_id, producto_id, plantilla_id, composicion)
values ('dddddddd-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000001',
        'dddddddd-0000-0000-0000-000000000002', 'catalogo-producto',
        '{"origen":"agente","encuadre":{"centro_x":0.5,"centro_y":0.5,"zoom":1.2}}');

do $$
begin
  insert into crearticulo.piezas (negocio_id, producto_id, plantilla_id, composicion)
  values ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002', 'catalogo-producto', '[]');
  raise exception 'FALLA: se aceptó una composición que no es un objeto';
exception when check_violation then null;
end;
$$;

-- Otro dueño no ve la pieza.
set local role authenticated;
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', true);
do $$
begin
  if exists (select 1 from crearticulo.piezas where id = 'dddddddd-0000-0000-0000-000000000003') then
    raise exception 'FALLA: otro dueño ve una pieza ajena';
  end if;
  if not exists (select 1 from crearticulo.plantillas where id = 'catalogo-producto') then
    raise exception 'FALLA: las plantillas deberían verse con cualquier sesión';
  end if;
end;
$$;

-- La dueña sí la ve, y su decisión queda en aprobaciones.
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', true);
insert into crearticulo.aprobaciones (negocio_id, entidad, entidad_id, decision)
values ('dddddddd-0000-0000-0000-000000000001', 'pieza', 'dddddddd-0000-0000-0000-000000000003', 'aprobada');
do $$
begin
  if (select composicion->>'origen' from crearticulo.piezas where id = 'dddddddd-0000-0000-0000-000000000003') <> 'agente' then
    raise exception 'FALLA: la dueña no ve su pieza';
  end if;
end;
$$;

rollback;
