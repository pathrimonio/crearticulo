-- La marca guarda su presentación (estilo de las fichas según el rubro).
begin;

insert into auth.users (id, email) values ('55555555-5555-5555-5555-555555555555', 'luis@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values ('55555555-5555-5555-5555-555555555555');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('dddddddd-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555', 'Transportes Luis', 'Carga pesada a todo el Perú', 'Transporte');

-- El agente (service_role) propone una marca con presentación, y otra sin ella (como las anteriores).
insert into crearticulo.marcas (negocio_id, version, paleta, tipografias, tono_voz, presentacion)
values ('dddddddd-0000-0000-0000-000000000001', 1,
  '[{"hex":"#0B3D91","rol":"primario","nombre":"Azul"},{"hex":"#F2A900","rol":"acento","nombre":"Ámbar"},{"hex":"#FFFFFF","rol":"fondo","nombre":"Blanco"},{"hex":"#111111","rol":"texto","nombre":"Negro"}]',
  '{"titulos":"Oswald","cuerpo":"Inter"}', 'Directo y confiable',
  '{"estilo":"tecnico","densidad":"compacta","esquinas":"rectas","motivo":"En logística se compra por datos y confianza"}');
insert into crearticulo.marcas (negocio_id, version, paleta, tipografias, tono_voz)
values ('dddddddd-0000-0000-0000-000000000001', 2,
  '[{"hex":"#0B3D91","rol":"primario","nombre":"Azul"},{"hex":"#F2A900","rol":"acento","nombre":"Ámbar"},{"hex":"#FFFFFF","rol":"fondo","nombre":"Blanco"},{"hex":"#111111","rol":"texto","nombre":"Negro"}]',
  '{"titulos":"Oswald","cuerpo":"Inter"}', 'Directo y confiable');

do $$
begin
  if (select presentacion ->> 'estilo' from crearticulo.marcas where version = 1 and negocio_id = 'dddddddd-0000-0000-0000-000000000001') <> 'tecnico' then
    raise exception 'FALLA: no se guardó la presentación';
  end if;
  if (select presentacion from crearticulo.marcas where version = 2 and negocio_id = 'dddddddd-0000-0000-0000-000000000001') is not null then
    raise exception 'FALLA: una marca sin presentación debería quedar en null';
  end if;
end;
$$;

do $$
begin
  update crearticulo.marcas set presentacion = '{"estilo":"brutalista"}' where version = 2 and negocio_id = 'dddddddd-0000-0000-0000-000000000001';
  raise exception 'FALLA: se aceptó un estilo de presentación que no existe';
exception when check_violation then null;
end;
$$;

rollback;
