-- Fuentes de fotos para un producto nuevo: los servicios gratis se anotan con
-- costo 0, la foto guarda su fuente y licencia, y la caché de Pixabay solo la
-- toca la cuenta de servicio.
begin;

insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999993', 'sara@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values ('99999999-9999-9999-9999-999999999993');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('dddddddd-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999993', 'Deportes Sara', 'Todo para entrenar', 'Deportes');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001', 'Pelota de fútbol');

insert into crearticulo.costos_api (negocio_id, agente, servicio, tipo, modelo, imagenes, creditos, costo_usd, gratuita, precios_del)
values
  ('dddddddd-0000-0000-0000-000000000001', 'fotos', 'serper', 'busqueda', 'serper-images', 4, 1, 0, true, '2026-12-11'),
  ('dddddddd-0000-0000-0000-000000000001', 'fotos', 'pixabay', 'busqueda', 'pixabay', 2, 0, 0, true, '2026-12-11'),
  ('dddddddd-0000-0000-0000-000000000001', 'fotos', 'openverse', 'busqueda', 'openverse', 2, 0, 0, true, '2026-12-11');

insert into crearticulo.imagenes_encontradas
  (negocio_id, producto_id, imagen_url, pagina_url, pagina_titulo, dominio, origen, fuente, licencia, autor)
values ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002',
        'https://cdn.pixabay.com/photo/pelota.jpg', 'https://pixabay.com/photos/pelota-1/', 'pelota, fútbol',
        'pixabay.com', 'buscador_web', 'pixabay', 'Licencia de Pixabay', 'autor1');

do $$
begin
  insert into crearticulo.imagenes_encontradas (negocio_id, producto_id, imagen_url, pagina_url, dominio, origen, fuente)
  values ('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002',
          'https://ejemplo.com/a.jpg', 'https://ejemplo.com/', 'ejemplo.com', 'buscador_web', 'otra');
  raise exception 'FALLA: se aceptó una fuente de fotos que no usamos';
exception when check_violation then null;
end;
$$;

insert into crearticulo.cache_de_busquedas (servicio, consulta, respuesta)
values ('pixabay', 'pelota de fútbol', '[]'::jsonb);

-- El dueño no ve ni toca la caché.
set local role authenticated;
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999993', true);
do $$
begin
  perform 1 from crearticulo.cache_de_busquedas;
  raise exception 'FALLA: el dueño pudo leer la caché de búsquedas';
exception when insufficient_privilege then null;
end;
$$;
do $$
begin
  if (select count(*) from crearticulo.costos_api where gratuita and costo_usd = 0) <> 3 then
    raise exception 'FALLA: el dueño no ve las búsquedas gratis de fotos';
  end if;
end;
$$;

rollback;
