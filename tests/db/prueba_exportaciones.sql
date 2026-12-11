-- Iteración 4 (HU10 c4): cada descarga queda registrada con la versión de la
-- marca. Solo la cuenta de servicio (el coordinador) la registra; el dueño ve
-- las suyas y no las de otro negocio.
begin;

insert into auth.users (id, email) values
  ('77777777-7777-7777-7777-777777777777', 'lucia@ejemplo.pe'),
  ('88888888-8888-8888-8888-888888888888', 'otra@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('77777777-7777-7777-7777-777777777777'), ('88888888-8888-8888-8888-888888888888');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('eeeeeeee-0000-0000-0000-000000000001', '77777777-7777-7777-7777-777777777777', 'Velas Lucía', 'Velas de soya hechas a mano', 'Decoración');
insert into crearticulo.marcas (id, negocio_id, version, paleta, tipografias, tono_voz, estado)
values ('eeeeeeee-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 2,
        '[{"rol":"primario","hex":"#112233"},{"rol":"fondo","hex":"#FFFFFF"},{"rol":"texto","hex":"#000000"},{"rol":"acento","hex":"#FFAA00"}]',
        '{"titulos":"Lora","cuerpo":"Inter"}', 'Sereno', 'aprobada');

-- Lo que registra el coordinador.
insert into crearticulo.exportaciones (negocio_id, tipo, ruta, marca_id)
values ('eeeeeeee-0000-0000-0000-000000000001', 'pdf', 'catalogo-velas-lucia.pdf', 'eeeeeeee-0000-0000-0000-000000000002');

do $$
begin
  insert into crearticulo.exportaciones (negocio_id, tipo, ruta) values ('eeeeeeee-0000-0000-0000-000000000001', 'docx', 'x.docx');
  raise exception 'FALLA: se aceptó un tipo de descarga que no existe';
exception when check_violation then null;
end;
$$;

-- La dueña ve su descarga con la versión de su marca.
set local role authenticated;
select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', true);
do $$
declare
  v integer;
begin
  select m.version into v from crearticulo.exportaciones e join crearticulo.marcas m on m.id = e.marca_id;
  if v is distinct from 2 then
    raise exception 'FALLA: la dueña no ve su descarga con la versión de la marca (vio %)', v;
  end if;
end;
$$;

-- No puede registrar descargas por su cuenta: eso lo hace el coordinador.
do $$
begin
  insert into crearticulo.exportaciones (negocio_id, tipo, ruta) values ('eeeeeeee-0000-0000-0000-000000000001', 'pdf', 'x.pdf');
  raise exception 'FALLA: la dueña registró una descarga directamente';
exception when insufficient_privilege then null;
end;
$$;

-- Otra dueña no ve la descarga ajena.
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', true);
do $$
begin
  if exists (select 1 from crearticulo.exportaciones) then
    raise exception 'FALLA: otra dueña ve una descarga ajena';
  end if;
end;
$$;

rollback;
