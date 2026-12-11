# Crearticulo

Convierte las fotos y datos de un pequeño negocio en un catálogo con marca propia: paleta, tipografías y tono, fichas por producto, imágenes listas para redes y descargas en PDF, JPG y hoja de cálculo. Lo hacen agentes de IA coordinados, y el dueño aprueba cada paso.

Las historias de usuario, criterios, flujos y modelo de datos viven en el portal pathrimonio.site (proyecto Crearticulo). Este repositorio es el producto.

## Estructura

```
apps/web/              aplicación del dueño (Vite + React + Tailwind)
packages/agents/       contratos de los agentes (zod), prompts, coordinador y reglas puras
packages/templates/    plantillas y variables de marca para la vista previa y las exportaciones
supabase/migrations/   schema "crearticulo", RLS y políticas
supabase/functions/    un agente por función y el coordinador (Edge Functions, prefijo crearticulo-)
tests/                 pruebas de base de datos y E2E (Playwright)
fixtures/demo/         negocio de ejemplo y respuestas grabadas de los agentes
```

## Dónde corre

Usa el proyecto de Supabase del portal, en su propio schema `crearticulo`, con
las mismas cuentas de usuario, y un proyecto gratuito de Vercel para la web.
Los pasos están en [docs/despliegue.md](docs/despliegue.md).

## Comandos

```
npm install
npm test            # unitarias e integración (vitest)
npm run typecheck
npm run build
npm run test:db     # migraciones, RLS y aislamiento del portal contra un Postgres (DATABASE_URL)
npm run test:e2e    # Playwright contra la web en modo demo
```

## Modo demo

Sin variables de Supabase, la web corre en modo demo: guarda todo en el navegador y el Estratega responde con las respuestas de ejemplo de `fixtures/demo`, usando la misma máquina de estados del coordinador que el servidor. Sirve para la demo de respaldo y para las pruebas E2E sin gastar llamadas al modelo.

Opciones en la dirección: `?velocidad=rapida`, `?simular_fallo=1` (el primer intento falla y se reintenta) y `?simular_fallo=siempre`.

## Estado

Iteración 1 (HU01 a HU05, coordinador y avance en vivo básico). La marca se ve aplicada a una página de catálogo y una ficha de ejemplo; aprobada la marca, el Taxónomo queda en cola para la iteración 2.
