# Crearticulo

Convierte las fotos y datos de un pequeño negocio en un catálogo con marca propia: paleta, tipografías y tono, fichas por producto, imágenes listas para redes y descargas en PDF, JPG y hoja de cálculo. Lo hacen agentes de IA coordinados, y el dueño aprueba cada paso.

Las historias de usuario, criterios, flujos y modelo de datos viven en el portal pathrimonio.site (proyecto Crearticulo). Este repositorio es el producto.

## Estructura

```
apps/web/              aplicación del dueño (Vite + React + Tailwind)
packages/agents/       contratos de los agentes (zod), prompts, coordinador y reglas puras
packages/templates/    plantillas y variables de marca para la vista previa y las exportaciones
supabase/migrations/   esquema, RLS y políticas
supabase/functions/    un agente por función y el coordinador (Edge Functions)
tests/                 pruebas de base de datos y E2E (Playwright)
fixtures/demo/         negocio de ejemplo y respuestas grabadas de los agentes
```

## Comandos

```
npm install
npm test            # unitarias e integración (vitest)
npm run typecheck
npm run build
npm run test:db     # migraciones y RLS contra un Postgres local (DATABASE_URL)
npm run test:e2e    # Playwright contra la web en modo demo
```

## Modo demo

Sin variables de Supabase, la web corre en modo demo: guarda todo en el navegador y los agentes responden con las respuestas grabadas de `fixtures/demo`. Sirve para la demo de respaldo y para las pruebas E2E sin gastar llamadas al modelo.
