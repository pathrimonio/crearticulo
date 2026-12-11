-- Pruebas de RLS y reglas de la base.
-- Criterios: "cada dueño ve solo su negocio" (control de acceso), "aprobaciones
-- de solo inserción con marca temporal" (persistir y auditar), HU01 (negocio con
-- al menos nombre, frase y rubro), HU02 (paleta de 4 a 6 colores).
begin;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ana@ejemplo.pe'),
  ('22222222-2222-2222-2222-222222222222', 'beto@ejemplo.pe'),
  ('33333333-3333-3333-3333-333333333333', 'admin@ejemplo.pe');

-- Archivos del portal en su propio bucket, con rutas que no son uuid: las
-- políticas de Crearticulo no deben romper su lectura.
insert into storage.objects (bucket_id, name) values ('interface-captures', 'capturas/pantalla-1.png');

-- La web crea el perfil al entrar. Nadie puede darse el rol de administrador.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
insert into crearticulo.perfiles (usuario_id) values ('11111111-1111-1111-1111-111111111111');
do $$
begin
  insert into crearticulo.perfiles (usuario_id, rol) values ('22222222-2222-2222-2222-222222222222', 'dueno');
  raise exception 'FALLA: alguien creó el perfil de otra persona';
exception when insufficient_privilege then null;
end;
$$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
do $$
begin
  insert into crearticulo.perfiles (usuario_id, rol) values ('22222222-2222-2222-2222-222222222222', 'administrador');
  raise exception 'FALLA: un usuario se dio el rol de administrador';
exception when insufficient_privilege then null;
end;
$$;
do $$
begin
  if (select count(*) from storage.objects where bucket_id = 'interface-captures') <> 1 then
    raise exception 'FALLA: las políticas de Crearticulo afectaron los archivos del portal';
  end if;
end;
$$;
reset role;
insert into crearticulo.perfiles (usuario_id, rol) values ('33333333-3333-3333-3333-333333333333', 'administrador');

-- Ana crea su negocio, un producto y la foto original.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

insert into crearticulo.negocios (id, nombre, frase, rubro)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Dulces Ana', 'Hecho en casa, con cariño', 'Repostería');

insert into crearticulo.productos (id, negocio_id, nombre, precio)
values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Torta de chocolate', 45);

insert into crearticulo.fotos (producto_id, tipo, ruta)
values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'original',
        'aaaaaaaa-0000-0000-0000-000000000001/aaaaaaaa-0000-0000-0000-0000000000a1/torta.jpg');

insert into storage.objects (bucket_id, name)
values ('crearticulo-fotos', 'aaaaaaaa-0000-0000-0000-000000000001/aaaaaaaa-0000-0000-0000-0000000000a1/torta.jpg');

do $$
begin
  if (select dueno_id from crearticulo.negocios) <> '11111111-1111-1111-1111-111111111111' then
    raise exception 'FALLA: el negocio no quedó a nombre de quien lo creó';
  end if;
  if (select moneda from crearticulo.negocios) <> 'PEN' then
    raise exception 'FALLA: la moneda por defecto no es PEN';
  end if;
end;
$$;

-- Un negocio sin frase no se guarda.
do $$
begin
  insert into crearticulo.negocios (nombre, frase, rubro) values ('Sin frase', '  ', 'Ropa');
  raise exception 'FALLA: se guardó un negocio con la frase vacía';
exception when check_violation then null;
end;
$$;

-- Ana no puede subir una foto ya "mejorada": eso lo hace el Diseñador.
do $$
begin
  insert into crearticulo.fotos (producto_id, tipo, ruta)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'mejorada', 'x/y/z.jpg');
  raise exception 'FALLA: el dueño pudo crear una foto mejorada';
exception when insufficient_privilege then null;
end;
$$;

-- Beto no ve nada de Ana.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

do $$
begin
  if (select count(*) from crearticulo.negocios) <> 0 then
    raise exception 'FALLA: un dueño ve el negocio de otro';
  end if;
  if (select count(*) from crearticulo.productos) <> 0 then
    raise exception 'FALLA: un dueño ve productos de otro';
  end if;
  if (select count(*) from crearticulo.fotos) <> 0 then
    raise exception 'FALLA: un dueño ve fotos de otro';
  end if;
  if (select count(*) from storage.objects where bucket_id = 'crearticulo-fotos') <> 0 then
    raise exception 'FALLA: un dueño ve archivos de fotos de otro';
  end if;
end;
$$;

-- Beto no puede agregar productos al negocio de Ana.
do $$
begin
  insert into crearticulo.productos (negocio_id, nombre)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Intruso');
  raise exception 'FALLA: un dueño agregó productos a un negocio ajeno';
exception when insufficient_privilege then null;
end;
$$;

-- Beto no puede subir archivos a la carpeta del negocio de Ana.
do $$
begin
  insert into storage.objects (bucket_id, name)
  values ('crearticulo-fotos', 'aaaaaaaa-0000-0000-0000-000000000001/aaaaaaaa-0000-0000-0000-0000000000a1/intruso.jpg');
  raise exception 'FALLA: un dueño subió archivos a la carpeta de otro';
exception when insufficient_privilege then null;
end;
$$;

-- Beto no puede registrar una aprobación sobre el negocio de Ana.
do $$
begin
  insert into crearticulo.aprobaciones (negocio_id, entidad, entidad_id, decision)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'marca', gen_random_uuid(), 'aprobada');
  raise exception 'FALLA: un dueño aprobó algo de un negocio ajeno';
exception when insufficient_privilege then null;
end;
$$;

-- El administrador lee todo.
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
do $$
begin
  if (select count(*) from crearticulo.negocios) <> 1 then
    raise exception 'FALLA: el administrador no ve los negocios';
  end if;
end;
$$;

-- El agente (service_role) propone una marca; Ana la aprueba.
reset role;
set local role service_role;

insert into crearticulo.ejecuciones (id, negocio_id, etapa, estado)
values ('eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aprobacion_marca', 'espera_dueno');

insert into crearticulo.pasos_agente (ejecucion_id, agente, estado, intentos)
values ('eeeeeeee-0000-0000-0000-000000000001', 'estratega', 'listo', 1);

insert into crearticulo.marcas (id, negocio_id, version, paleta, tipografias, tono_voz)
values (
  'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1,
  '[{"hex":"#5B2A86"},{"hex":"#F4EDE4"},{"hex":"#E07A5F"},{"hex":"#2D2A32"}]',
  '{"titulos":"Fraunces","cuerpo":"Inter"}', 'Cálido y cercano'
);

-- Paleta de 3 colores: rechazada por la base.
do $$
begin
  insert into crearticulo.marcas (negocio_id, version, paleta, tipografias, tono_voz)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 2,
          '[{"hex":"#000000"},{"hex":"#FFFFFF"},{"hex":"#FF0000"}]', '{}', 'x');
  raise exception 'FALLA: se guardó una paleta de 3 colores';
exception when check_violation then null;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

insert into crearticulo.aprobaciones (negocio_id, entidad, entidad_id, decision, comentario)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'marca', 'bbbbbbbb-0000-0000-0000-000000000001', 'aprobada', 'Me encanta');

do $$
declare
  fila record;
begin
  select * into fila from crearticulo.aprobaciones;
  if fila.usuario_id <> '11111111-1111-1111-1111-111111111111' or fila.created_at is null then
    raise exception 'FALLA: la aprobación no guardó quién y cuándo';
  end if;
  if (select count(*) from crearticulo.pasos_agente) <> 1 then
    raise exception 'FALLA: el dueño no ve el avance de su propia ejecución';
  end if;
end;
$$;

-- Ana no puede editar ni borrar su aprobación, ni cambiar el estado de la marca.
do $$
begin
  update crearticulo.aprobaciones set comentario = 'cambiado';
  raise exception 'FALLA: el dueño editó una aprobación';
exception when insufficient_privilege then null;
end;
$$;

do $$
begin
  update crearticulo.marcas set estado = 'aprobada';
  raise exception 'FALLA: el dueño cambió el estado de una marca directo en la tabla';
exception when insufficient_privilege then null;
end;
$$;

-- Ni siquiera la cuenta de servicio puede editar o borrar aprobaciones.
reset role;
set local role service_role;

do $$
begin
  update crearticulo.aprobaciones set comentario = 'cambiado';
  raise exception 'FALLA: se editó una aprobación con la cuenta de servicio';
exception when insufficient_privilege then null;
end;
$$;

do $$
begin
  delete from crearticulo.aprobaciones;
  raise exception 'FALLA: se borró una aprobación con la cuenta de servicio';
exception when insufficient_privilege then null;
end;
$$;

-- Solo una marca aprobada por negocio.
update crearticulo.marcas set estado = 'aprobada' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
insert into crearticulo.marcas (negocio_id, version, paleta, tipografias, tono_voz, estado)
values ('aaaaaaaa-0000-0000-0000-000000000001', 2,
        '[{"hex":"#111111"},{"hex":"#EEEEEE"},{"hex":"#CC3300"},{"hex":"#336699"}]',
        '{"titulos":"Lora","cuerpo":"Inter"}', 'Sereno', 'propuesta');
do $$
begin
  update crearticulo.marcas set estado = 'aprobada' where version = 2;
  raise exception 'FALLA: quedaron dos marcas aprobadas en el mismo negocio';
exception when unique_violation then null;
end;
$$;

-- Una sola ejecución viva por negocio.
do $$
begin
  insert into crearticulo.ejecuciones (negocio_id) values ('aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'FALLA: se abrió una segunda ejecución viva para el mismo negocio';
exception when unique_violation then null;
end;
$$;

-- Borrar la cuenta de un usuario del portal borra en cascada su negocio en
-- Crearticulo, aprobaciones incluidas, sin bloquear la baja.
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$
begin
  if (select count(*) from crearticulo.negocios) <> 0 or (select count(*) from crearticulo.aprobaciones) <> 0 then
    raise exception 'FALLA: quedaron datos de un usuario borrado';
  end if;
end;
$$;

rollback;
