-- Llamadas con la clave gratuita de Gemini.
--
-- Los textos (marca, secciones, búsqueda, fichas, análisis de fotos y pies
-- para redes) van con una clave de un proyecto de Google sin facturación,
-- en el nivel gratuito de la API; solo las imágenes (escenas) usan la clave
-- de pago. Cada llamada hecha con la gratuita queda con gratuita = true y
-- costo 0, para que el dueño vea qué se cobra y qué no.
alter table crearticulo.costos_api
  add column gratuita boolean not null default false;

alter table crearticulo.costos_api
  add constraint costos_api_gratuita_sin_costo check (not gratuita or coalesce(costo_usd, 0) = 0);

comment on column crearticulo.costos_api.gratuita is
  'Hecha con la clave gratuita de Gemini (proyecto sin facturación): no cuesta';
