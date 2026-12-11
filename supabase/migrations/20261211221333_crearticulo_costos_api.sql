-- Costos de las llamadas a APIs (Gemini y Tavily).
--
-- Cada vez que un agente llama a Gemini (textos o imágenes) o a Tavily
-- (búsquedas de productos de marca), queda una fila con lo que usó y su costo
-- en dólares, para que el dueño vea cuánto cuesta su catálogo. Los precios
-- salen de la tabla del código (packages/agents/src/costos.ts) y precios_del
-- dice de qué fecha son. Si el modelo no tiene precio conocido, costo_usd
-- queda vacío y la app lo cuenta aparte.
--
-- Solo escribe la cuenta de servicio (los agentes); el dueño solo lee lo suyo.
create table crearticulo.costos_api (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references crearticulo.negocios (id) on delete cascade,
  producto_id uuid references crearticulo.productos (id) on delete set null,
  paso_id uuid references crearticulo.pasos_agente (id) on delete set null,
  agente text not null check (char_length(agente) between 1 and 40),
  servicio text not null check (servicio in ('gemini', 'tavily')),
  tipo text not null check (tipo in ('texto', 'imagen', 'busqueda')),
  modelo text check (char_length(modelo) <= 120),
  tokens_entrada integer check (tokens_entrada >= 0),
  tokens_salida integer check (tokens_salida >= 0),
  imagenes integer check (imagenes >= 0),
  creditos numeric(10, 2) check (creditos >= 0),
  costo_usd numeric(12, 6) check (costo_usd >= 0),
  precios_del date not null,
  created_at timestamptz not null default now()
);

create index costos_api_negocio_fecha_idx on crearticulo.costos_api (negocio_id, created_at desc);
create index costos_api_producto_idx on crearticulo.costos_api (producto_id);
create index costos_api_paso_idx on crearticulo.costos_api (paso_id);

comment on table crearticulo.costos_api is
  'Una fila por llamada a Gemini o Tavily, con lo que usó y su costo en dólares';

alter table crearticulo.costos_api enable row level security;

create policy costos_api_ver on crearticulo.costos_api for select to authenticated
  using (crearticulo.es_dueno(negocio_id) or crearticulo.es_admin());

revoke all on crearticulo.costos_api from anon, public;
grant select on crearticulo.costos_api to authenticated;
grant all on crearticulo.costos_api to service_role;
