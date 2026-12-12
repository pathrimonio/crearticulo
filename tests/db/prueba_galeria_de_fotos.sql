-- La galería de fotos: el tipo 'galeria' y el crédito de la foto se guardan, y
-- una fuente que no usamos se rechaza.
begin;

insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999994', 'galeria@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values ('99999999-9999-9999-9999-999999999994');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('eeeeeeee-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999994', 'Natación Galería', 'Todo para nadar', 'Deportes');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('eeeeeeee-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 'Bañador');

insert into crearticulo.fotos (producto_id, tipo, ruta, procedencia, aprobada, pagina_url, dominio, fuente, licencia, autor)
values ('eeeeeeee-0000-0000-0000-000000000002', 'galeria', 'eeee/galeria-1.jpg', 'internet', true,
        'https://pixabay.com/photos/banador-1/', 'pixabay.com', 'pixabay', 'Licencia de Pixabay', 'autor1');

do $$
begin
  if (select count(*) from crearticulo.fotos where producto_id = 'eeeeeeee-0000-0000-0000-000000000002' and tipo = 'galeria') <> 1 then
    raise exception 'FALLA: la foto de la galería no se guardó';
  end if;
  begin
    insert into crearticulo.fotos (producto_id, tipo, ruta, fuente)
    values ('eeeeeeee-0000-0000-0000-000000000002', 'galeria', 'eeee/galeria-2.jpg', 'otra');
    raise exception 'FALLA: se aceptó una fuente de fotos que no usamos';
  exception when check_violation then null;
  end;
end $$;

rollback;
