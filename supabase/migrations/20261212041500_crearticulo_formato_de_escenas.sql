-- Escenas con formato y estilo.
--
-- La función crearticulo-escenas ahora pide a Gemini la proporción del lugar
-- donde se va a usar la escena (catálogo y post 1:1, post vertical 4:5,
-- historia 9:16) en vez de recortarla después, elige sola un estilo de foto
-- (ambiente del rubro, póster de estudio, foto de oferta o fondo limpio para
-- flyer) y puede pedir un tamaño (1K, 2K o 4K). Se guardan para saber qué se
-- pidió y cuánto costó. Las escenas de antes quedan como del catálogo.

alter table crearticulo.escenas
  add column formato text not null default 'catalogo'
    check (formato in ('catalogo', 'post', 'ficha', 'historia')),
  add column estilo text
    check (estilo is null or estilo in ('ambiente', 'estudio', 'oferta', 'fondo_limpio')),
  add column tamano text
    check (tamano is null or tamano in ('1K', '2K', '4K'));

comment on column crearticulo.escenas.formato is
  'Dónde se va a usar: catalogo y post (1:1), ficha (post vertical 4:5) o historia (9:16)';
comment on column crearticulo.escenas.estilo is
  'El estilo de foto que eligió la función: ambiente, estudio, oferta o fondo_limpio';
comment on column crearticulo.escenas.tamano is
  'El imageSize que se le pidió a Gemini; vacío si el modelo solo hace 1K';
