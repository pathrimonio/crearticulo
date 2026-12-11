-- Costos de las llamadas a APIs: solo escribe la cuenta de servicio, el dueño
-- ve los costos de su negocio y nadie más los ve.
begin;

insert into auth.users (id, email) values
  ('99999999-9999-9999-9999-999999999991', 'rosa@ejemplo.pe'),
  ('99999999-9999-9999-9999-999999999992', 'luis@ejemplo.pe');
insert into crearticulo.perfiles (usuario_id) values
  ('99999999-9999-9999-9999-999999999991'), ('99999999-9999-9999-9999-999999999992');
insert into crearticulo.negocios (id, dueno_id, nombre, frase, rubro)
values ('cccccccc-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999991', 'Celulares Rosa', 'Celulares con garantía', 'Tecnología');
insert into crearticulo.productos (id, negocio_id, nombre)
values ('cccccccc-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 'Celular A15');

-- La cuenta de servicio (los agentes) anota las llamadas.
insert into crearticulo.costos_api (negocio_id, producto_id, agente, servicio, tipo, modelo, tokens_entrada, tokens_salida, costo_usd, precios_del)
values ('cccccccc-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002', 'redactor', 'gemini', 'texto',
        'gemini-3-flash-preview', 2000, 2500, 0.0085, '2026-12-11');
insert into crearticulo.costos_api (negocio_id, producto_id, agente, servicio, tipo, modelo, creditos, costo_usd, precios_del)
values ('cccccccc-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002', 'buscador', 'tavily', 'busqueda',
        'tavily-basic', 1, 0.008, '2026-12-11');

do $$
begin
  insert into crearticulo.costos_api (negocio_id, agente, servicio, tipo, costo_usd, precios_del)
  values ('cccccccc-0000-0000-0000-000000000001', 'redactor', 'openai', 'texto', 0.01, '2026-12-11');
  raise exception 'FALLA: se aceptó un servicio que no usamos';
exception when check_violation then null;
end;
$$;

do $$
begin
  insert into crearticulo.costos_api (negocio_id, agente, servicio, tipo, costo_usd, precios_del)
  values ('cccccccc-0000-0000-0000-000000000001', 'redactor', 'gemini', 'texto', -1, '2026-12-11');
  raise exception 'FALLA: se aceptó un costo negativo';
exception when check_violation then null;
end;
$$;

-- Una llamada de texto con la clave gratuita queda marcada y sin costo.
insert into crearticulo.costos_api (negocio_id, agente, servicio, tipo, modelo, tokens_entrada, tokens_salida, costo_usd, gratuita, precios_del)
values ('cccccccc-0000-0000-0000-000000000001', 'estratega', 'gemini', 'texto', 'gemini-3-flash-preview', 1500, 2500, 0, true, '2026-12-11');

do $$
begin
  if (select gratuita from crearticulo.costos_api where agente = 'redactor') then
    raise exception 'FALLA: una llamada sin marcar quedó como gratuita';
  end if;
  insert into crearticulo.costos_api (negocio_id, agente, servicio, tipo, costo_usd, gratuita, precios_del)
  values ('cccccccc-0000-0000-0000-000000000001', 'redactor', 'gemini', 'texto', 0.01, true, '2026-12-11');
  raise exception 'FALLA: se aceptó una llamada gratuita con costo';
exception when check_violation then null;
end;
$$;

-- El dueño ve sus costos, pero no los anota ni los cambia.
set local role authenticated;
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999991', true);

do $$
begin
  if (select count(*) from crearticulo.costos_api) <> 3 then
    raise exception 'FALLA: el dueño no ve sus costos';
  end if;
  if (select sum(costo_usd) from crearticulo.costos_api) <> 0.0165 then
    raise exception 'FALLA: el total del dueño no cuadra';
  end if;
  if (select count(*) from crearticulo.costos_api where gratuita) <> 1 then
    raise exception 'FALLA: el dueño no ve qué llamadas fueron gratis';
  end if;
end;
$$;

do $$
begin
  insert into crearticulo.costos_api (negocio_id, agente, servicio, tipo, costo_usd, precios_del)
  values ('cccccccc-0000-0000-0000-000000000001', 'redactor', 'gemini', 'texto', 0, '2026-12-11');
  raise exception 'FALLA: el dueño pudo anotar un costo';
exception when insufficient_privilege then null;
end;
$$;

do $$
begin
  update crearticulo.costos_api set costo_usd = 0;
  raise exception 'FALLA: el dueño pudo cambiar un costo';
exception when insufficient_privilege then null;
end;
$$;

-- Otro dueño no los ve.
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999992', true);
do $$
begin
  if (select count(*) from crearticulo.costos_api) <> 0 then
    raise exception 'FALLA: otro dueño ve costos ajenos';
  end if;
end;
$$;

rollback;
