-- US-CRE-21: productos de marca comercial y fotos encontradas en internet.
-- Solo un producto puede ser de marca, el enlace debe ser https, cada foto
-- guarda su fuente, y el dueño solo mira sus fotos: decidir pasa por el
-- coordinador (cuenta de servicio).
begin;

insert into auth.users (id, email) values
  ('77777777-7777-7777-7777-777777777777', 'ana@ejemplo.pe'),
  ('88888888-8888-8888-8888-888888888888', 'otro2@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('77777777-7777-7777-7777-777777777777'), ('88888888-8888-8888-8888-888888888888');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('eeeeeeee-0000-0000-0000-000000000001', '77777777-7777-7777-7777-777777777777', 'Celulares Ana', 'Celulares con garantía', 'Tecnología');
insert into crearticulo.productos (id, negocio_id, nombre, notas_dueno, es_comercial, marca_modelo, enlace_oficial)
values ('eeeeeeee-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 'Celular A15',
        'Equipo nuevo, liberado', true, 'Samsung Galaxy A15', 'https://www.samsung.com/pe/a15/');

do $$
begin
  if (select es_comercial from crearticulo.productos where nombre = 'Celular A15') is not true then
    raise exception 'FALLA: no se guardó que el producto es de marca';
  end if;
  if (select es_comercial from crearticulo.productos where id <> 'eeeeeeee-0000-0000-0000-000000000002' limit 1) then
    raise exception 'FALLA: un producto sin marcar quedó como de marca';
  end if;
end;
$$;

do $$
begin
  insert into crearticulo.productos (negocio_id, tipo, nombre, es_comercial)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'servicio', 'Cambio de pantalla', true);
  raise exception 'FALLA: se aceptó un servicio marcado como de marca';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.productos (negocio_id, nombre, es_comercial, enlace_oficial)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'Audífonos', true, 'http://marca.com/audifonos');
  raise exception 'FALLA: se aceptó un enlace sin https';
exception when check_violation then null;
end;
$$;

-- La cuenta de servicio (el Buscador) guarda las fotos con su fuente.
insert into crearticulo.imagenes_encontradas (id, negocio_id, producto_id, imagen_url, pagina_url, pagina_titulo, dominio, origen, de_la_marca)
values ('eeeeeeee-0000-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002',
        'https://images.samsung.com/a15.jpg', 'https://www.samsung.com/pe/a15/', 'Galaxy A15', 'samsung.com', 'enlace_del_dueno', true);

do $$
begin
  insert into crearticulo.imagenes_encontradas (negocio_id, producto_id, imagen_url, pagina_url, dominio, origen)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002',
          'https://images.samsung.com/a15.jpg', 'https://www.samsung.com/pe/a15/', 'samsung.com', 'enlace_del_dueno');
  raise exception 'FALLA: se guardó dos veces la misma foto para el mismo producto';
exception when unique_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.imagenes_encontradas (negocio_id, producto_id, imagen_url, pagina_url, dominio, origen)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002',
          'http://images.samsung.com/b.jpg', 'https://www.samsung.com/pe/a15/', 'samsung.com', 'enlace_del_dueno');
  raise exception 'FALLA: se aceptó una foto sin https';
exception when check_violation then null;
end;
$$;

-- El bucket acepta fotos WEBP.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'crearticulo-fotos' and 'image/webp' = any (allowed_mime_types)) then
    raise exception 'FALLA: el bucket no acepta WEBP';
  end if;
end;
$$;

-- El dueño ve sus fotos encontradas, pero no las cambia.
set local role authenticated;
select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', true);

-- La decisión del dueño queda registrada en aprobaciones (el coordinador la escribe con su sesión).
insert into crearticulo.aprobaciones (negocio_id, entidad, entidad_id, decision)
values ('eeeeeeee-0000-0000-0000-000000000001', 'imagen_encontrada', 'eeeeeeee-0000-0000-0000-000000000003', 'aprobada');

do $$
begin
  if (select count(*) from crearticulo.imagenes_encontradas) <> 1 then
    raise exception 'FALLA: el dueño no ve sus fotos encontradas';
  end if;
  update crearticulo.imagenes_encontradas set estado = 'aprobada';
  raise exception 'FALLA: el dueño pudo aprobar sin pasar por el coordinador';
exception when insufficient_privilege then null;
end;
$$;

-- Otro dueño no las ve.
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', true);
do $$
begin
  if (select count(*) from crearticulo.imagenes_encontradas) <> 0 then
    raise exception 'FALLA: otro dueño ve las fotos encontradas ajenas';
  end if;
end;
$$;

rollback;
