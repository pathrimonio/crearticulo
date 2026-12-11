-- Iteración 3: imágenes (HU07 y HU09).
--
-- El Diseñador no genera píxeles: guarda en cada pieza cómo mostrar la foto
-- original (encuadre, ajustes de luz y color, fondo de la marca). La plantilla
-- aplica esa composición al dibujar la pieza, y la foto original no se toca.
alter table crearticulo.piezas
  add column composicion jsonb not null default '{}'::jsonb
  check (jsonb_typeof(composicion) = 'object');

comment on column crearticulo.piezas.composicion is
  'Cómo mostrar la foto en la plantilla: encuadre, ajustes, fondo, nota, avisos y origen (agente, original, respaldo o sin_foto)';

create index piezas_negocio_idx on crearticulo.piezas (negocio_id);
create index piezas_producto_idx on crearticulo.piezas (producto_id);

-- La plantilla de la página del catálogo con un producto por pieza.
insert into crearticulo.plantillas (id, tipo, nombre, version, referencias, activa)
values ('catalogo-producto', 'catalogo', 'Página de catálogo: un producto', 1, '[]'::jsonb, true)
on conflict (id) do nothing;

-- La web se entera en vivo de cada pieza nueva o decidida.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'crearticulo' and tablename = 'piezas'
     ) then
    alter publication supabase_realtime add table crearticulo.piezas;
  end if;
end $$;
