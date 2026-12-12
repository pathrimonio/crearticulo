-- Varias fotos de internet por producto: al agregarlo, el dueño puede elegir
-- hasta 4. La primera sigue siendo la principal (tipo 'ilustrativa', la que
-- usan el mosaico, las escenas y el PDF); las demás se guardan como 'galeria'
-- y solo se ven en la ficha. Ningún proceso que busca la foto principal lee
-- 'galeria', así que nada de lo anterior cambia.
--  - fotos acepta el tipo 'galeria'.
--  - fotos guarda de dónde salió una foto de internet, para dar el crédito.

alter table crearticulo.fotos drop constraint fotos_tipo_check;
alter table crearticulo.fotos add constraint fotos_tipo_check
  check (tipo in ('original', 'recortada', 'mejorada', 'ilustrativa', 'galeria'));

alter table crearticulo.fotos
  add column pagina_url text check (pagina_url is null or char_length(pagina_url) <= 2000),
  add column dominio text check (dominio is null or char_length(dominio) <= 253),
  add column fuente text check (fuente is null or fuente in ('tavily', 'serper', 'pixabay', 'openverse')),
  add column licencia text check (licencia is null or char_length(licencia) <= 120),
  add column autor text check (autor is null or char_length(autor) <= 120);
