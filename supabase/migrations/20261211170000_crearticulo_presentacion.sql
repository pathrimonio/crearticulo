-- La presentación de la marca: cómo se muestran las fichas y la página del
-- negocio según su rubro (editorial, vitrina, ficha técnica o cercano). La
-- decide el Estratega de marca. Las marcas anteriores quedan sin ella y la
-- web elige una por el rubro.
alter table crearticulo.marcas
  add column presentacion jsonb
  check (
    presentacion is null
    or (
      jsonb_typeof(presentacion) = 'object'
      and presentacion ->> 'estilo' in ('editorial', 'vitrina', 'tecnico', 'cercano')
    )
  );

comment on column crearticulo.marcas.presentacion is
  'Cómo se presentan las fichas: {estilo, densidad, esquinas, motivo}. La decide el Estratega según el rubro.';
