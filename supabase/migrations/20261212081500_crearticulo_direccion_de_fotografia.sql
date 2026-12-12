-- Dirección de fotografía de las escenas con IA.
--
-- 1. El director de fotografía (Gemini con la clave gratuita) mira una foto de
--    cada producto del negocio y fija un estilo fotográfico para todo el
--    catálogo: fondo, luz, sombras, encuadre y tonos. Se guarda con la marca
--    aprobada, se define una sola vez por versión de la marca y lo usan todas
--    las escenas.
-- 2. La primera escena que el dueño aprobó de otro producto va como referencia
--    de estilo con las escenas que siguen; se guarda cuál fue.
-- 3. Al terminar cada escena, una revisión de fidelidad compara la foto
--    original con la escena y guarda si el producto se ve igual y, si cambió,
--    el aviso para el dueño.

alter table crearticulo.marcas
  add column estilo_fotografico jsonb
    check (estilo_fotografico is null or jsonb_typeof(estilo_fotografico) = 'object');

comment on column crearticulo.marcas.estilo_fotografico is
  'Estilo fotográfico del catálogo que fijó el director de fotografía: fondo, luz, sombras, encuadre, tonos, descripcion, fotos y definido_el';

alter table crearticulo.escenas
  add column fiel boolean,
  add column aviso text check (aviso is null or char_length(aviso) <= 300),
  add column estilo_de uuid references crearticulo.escenas (id) on delete set null;

comment on column crearticulo.escenas.fiel is
  'Revisión de fidelidad: true si el producto se ve igual que en su foto, false si cambió, vacío si no se revisó';
comment on column crearticulo.escenas.aviso is
  'Qué revisar antes de usar la escena, cuando el producto cambió';
comment on column crearticulo.escenas.estilo_de is
  'La escena aprobada de otro producto que se mandó como referencia de estilo';
