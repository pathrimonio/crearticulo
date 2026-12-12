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
deska-panel/           Crearticulo como panel de comunidad de Deska (sin build)
tools/deska-panel/     revisión del panel.json y de la lógica del panel, sin Deska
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

## Panel de Deska

`deska-panel/` es Crearticulo como panel de comunidad de [Deska](https://deska.dev): una carpeta de HTML, CSS y JavaScript con su `panel.json`, sin build ni servidor. Dentro de Deska arma el catálogo de un negocio en el escritorio, y los agentes de Deska (Claude Code, Codex, Cursor y los demás) pueden usar sus acciones para hacer el trabajo.

**Qué hace.** El mismo camino que la web, en tres pasos. La persona escribe el nombre de su negocio, sube las fotos de sus productos y toca **Armar mi catálogo**. El panel le prepara el pedido para su agente de Deska (botón **Send to task** de Deska) y muestra a su equipo trabajando: Ordena tus productos, Escribe tus fichas, Diseña tu marca y Arma tu catálogo, cada uno con su estado (En espera, Trabajando, Te toca a ti, Listo). Cuando el agente propone la marca, la persona la ve en una portada y toca **Me gusta, seguir** o **Pedir otra**. Al final ve **Tu catálogo está listo** con tres entregables: el catálogo para WhatsApp (una página lista para imprimir en PDF), la lista en Excel y un mensaje con precios para copiar. Los datos del negocio, los productos, los colores y los productos por página se cambian en **Cambiar algo**, y cada cambio se puede deshacer.

**Acciones para los agentes (MCP del panel).**

| Acción | Tipo | Qué hace |
| --- | --- | --- |
| `set_business` | escritura | Nombre, rubro, ciudad, moneda y WhatsApp del negocio |
| `add_product` | escritura | Agrega un producto con precio, descripción, categoría, etiquetas y foto de la carpeta de la tarea |
| `update_product` | escritura | Cambia un producto buscado por su nombre |
| `remove_product` | escritura | Quita un producto (la persona puede deshacerlo) |
| `set_brand` | escritura | Propone colores, letra, tono y frase; queda pendiente hasta que la persona la apruebe |
| `propose_brand` | escritura | El panel propone la marca él solo con los colores de las fotos que ya tiene; sirve para Dex, que no puede leer |
| `set_layout` | escritura | 2, 3 o 4 productos por página |
| `read_catalog` | lectura | Estado del catálogo y lo que falta para terminar |
| `read_photos` | lectura | Las fotos de los productos, para describirlas |
| `prepare_catalog` | escritura | Avisa a la persona que su catálogo está listo para guardar |

Aprobar la marca y guardar los archivos los hace solo la persona, desde el panel.

**Dex o una tarea.** Dex, el asistente de Deska, solo puede usar las acciones de escritura: no lee el catálogo, así que no ve los productos. Para que un agente complete los productos, pídeselo a una tarea de Deska (Claude Code, Codex u otro) o toca **Send to task**: el panel lo deja siempre listo con la lista de productos y hasta 6 fotos. A Dex sí se le puede pedir la marca, con `propose_brand`.

**Cómo instalarlo.** Hace falta un Deska que acepte paneles con acciones para agentes (`"sdk": 4`).

1. Descarga este repositorio (en GitHub: **Code › Download ZIP**) y descomprímelo. Solo necesitas la carpeta `deska-panel/`.
2. En Deska abre **Marketplace › Yours › My panels › Create a panel** (Build a panel) y elige **Load a folder**.
3. Elige la carpeta `deska-panel`, la que tiene `panel.json`. Deska la revisa, la marca como Ready y agrega el panel a tu escritorio.
4. Deja encendido **Your agents can use this panel's MCP** para que tus agentes puedan usar sus acciones.
5. Pruébalo: abre una tarea supervisada y pídele al agente *"Lista los paneles que puedes usar y arma mi catálogo en Crearticulo con las fotos de esta carpeta"*. Debe llamar a `panels_connected` y luego a las acciones del panel.

**Antes de enviarlo a Deska.** Saca de 1 a 5 capturas del panel en tu escritorio (PNG, JPEG o WebP, hasta 2 MB y de 320 a 4.096 px por lado) y ponlas en `deska-panel/screenshots/`, al lado de `panel.json`. Luego, en Loaded folders, usa **Submit…** sobre la carpeta. Cada versión nueva sube el número de `version`.

Para revisarlo sin Deska: `node tools/deska-panel/check.mjs` valida `panel.json` con las reglas publicadas de Deska y recorre un catálogo completo con la lógica del panel.

**Límites.** Al declarar `agent`, Deska no deja que el panel use internet: no llama a la API de Crearticulo y todo queda guardado en el panel, en la computadora de la persona. Por eso el panel no usa los agentes de Crearticulo (Gemini): ahí el trabajo lo hacen los agentes de Deska. Esa regla es permanente para el id `crearticulo`; un panel que hable con la app web tendría que publicarse con otro id.

## Modo demo

Sin variables de Supabase, la web corre en modo demo: guarda todo en el navegador y el Estratega responde con las respuestas de ejemplo de `fixtures/demo`, usando la misma máquina de estados del coordinador que el servidor. Sirve para la demo de respaldo y para las pruebas E2E sin gastar llamadas al modelo.

Opciones en la dirección: `?velocidad=rapida`, `?simular_fallo=1` (el primer intento falla y se reintenta) y `?simular_fallo=siempre`.

## Estado

Iteración 1 (HU01 a HU05, coordinador y avance en vivo básico). La marca se ve aplicada a una página de catálogo y una ficha de ejemplo; aprobada la marca, el Taxónomo queda en cola para la iteración 2.
