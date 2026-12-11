-- Un negocio puede vender servicios, no solo productos.
-- La tabla sigue llamándose productos: cada fila es algo que el negocio ofrece.
alter table crearticulo.productos
  add column tipo text not null default 'producto'
  check (tipo in ('producto', 'servicio'));

comment on column crearticulo.productos.tipo is
  'producto o servicio: lo que el negocio ofrece en esa fila';
