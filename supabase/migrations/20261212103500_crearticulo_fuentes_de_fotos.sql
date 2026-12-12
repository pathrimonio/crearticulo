-- Más fuentes para la foto de un producto nuevo: Google (Serper) y dos bancos
-- de fotos libres (Pixabay y Openverse), además de Tavily.
--  - costos_api acepta los servicios nuevos; los gratis se anotan con costo 0.
--  - imagenes_encontradas guarda de qué fuente salió la foto, su licencia y su
--    autor, para poder dar el crédito cuando la licencia lo pide.
--  - cache_de_busquedas guarda 24 horas las respuestas de Pixabay, como pide
--    su API. Solo la usa la función de fotos con la clave de servicio.

alter table crearticulo.costos_api drop constraint costos_api_servicio_check;
alter table crearticulo.costos_api add constraint costos_api_servicio_check
  check (servicio in ('gemini', 'tavily', 'serper', 'pixabay', 'openverse'));

alter table crearticulo.imagenes_encontradas
  add column fuente text check (fuente is null or fuente in ('tavily', 'serper', 'pixabay', 'openverse')),
  add column licencia text check (licencia is null or char_length(licencia) <= 120),
  add column autor text check (autor is null or char_length(autor) <= 120);

create table crearticulo.cache_de_busquedas (
  servicio text not null check (servicio in ('pixabay')),
  consulta text not null check (char_length(consulta) between 1 and 300),
  respuesta jsonb not null,
  created_at timestamptz not null default now(),
  primary key (servicio, consulta)
);

comment on table crearticulo.cache_de_busquedas is
  'Respuestas de bancos de fotos guardadas por 24 horas (Pixabay lo pide). Solo la lee y escribe la función crearticulo-fotos.';

alter table crearticulo.cache_de_busquedas enable row level security;
revoke all on crearticulo.cache_de_busquedas from anon, authenticated, public;
grant all on crearticulo.cache_de_busquedas to service_role;
