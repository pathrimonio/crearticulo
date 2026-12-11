# Despliegue de Crearticulo

Crearticulo usa el **mismo proyecto de Supabase del portal** (pathrimonio), en un
schema propio llamado `crearticulo`. No toca las tablas del portal (schema
`public`) y usa las mismas cuentas: quien entra al portal entra a Crearticulo.
La web se publica en un proyecto gratuito de Vercel aparte.

Nada de esto se aplica solo: cada paso que cambia la base o publica algo
espera el visto bueno del dueño del proyecto.

## 1. Exponer el schema en la Data API (lo hace el dueño del proyecto)

1. Entrar a Supabase, abrir el proyecto del portal.
2. Ir a **Project Settings → Data API**.
3. En **Exposed schemas**, agregar `crearticulo` sin quitar los que ya están
   (`public`, `graphql_public` y `sihay`).
4. Guardar.

Sin este paso la web y las funciones reciben el error "The schema must be one of
the following".

## 2. Aplicar la migración

Archivo: `supabase/migrations/20261211102823_crearticulo_esquema.sql`.

Estado: aplicada al proyecto del portal el 2026-12-11 (versión `20261211102823`).
El nombre del archivo usa esa misma versión para que `supabase db push` la
reconozca como ya aplicada.

También aplicada el 2026-12-11:
`supabase/migrations/20261211103325_crearticulo_search_path.sql`, que fija el
`search_path` de las dos funciones de disparador que marcó el asesor de seguridad.

También aplicada el 2026-12-11 (versión `20261211120127`):
`supabase/migrations/20261211120127_crearticulo_servicios.sql`, que agrega
`productos.tipo` (`producto` o `servicio`, por defecto `producto`). Las filas que
ya existían quedaron como producto.

Qué crea:
- El schema `crearticulo` con 16 tablas, todas con RLS.
- Funciones auxiliares solo dentro de `crearticulo`.
- El bucket privado `crearticulo-fotos` (JPG, PNG y HEIC de hasta 10 MB) y dos
  políticas en `storage.objects` que solo miran ese bucket.
- Las tablas `ejecuciones`, `pasos_agente` y `marcas` en la publicación de
  Realtime, para el avance en vivo, y `piezas` desde la iteración 3.
- Iteración 3 (`20261211163741_crearticulo_imagenes.sql`, aplicada): la columna
  `piezas.composicion` (encuadre, luz, color y fondo de cada imagen), dos
  índices, la plantilla `catalogo-producto` y `piezas` en Realtime.

Qué no toca: nada del schema `public`, ni los buckets del portal, ni el alta de
usuarios (no hay disparadores en `auth.users`). Las pruebas de `tests/db`
comprueban esto en cada PR.

## 3. Edge Functions

Funciones, con prefijo para no chocar con las del portal:

- `crearticulo-coordinador`: la llama la web con la sesión del dueño.
- `crearticulo-estratega`: solo la llama el coordinador con la clave de servicio.
- `crearticulo-taxonomo` (iteración 2): ordena el catálogo en secciones y tags. Solo la llama el coordinador. Usa `MODELO_RAPIDO`.
- `crearticulo-redactor` (iteración 2): escribe la ficha de cada producto, de a 3 a la vez. Solo la llama el coordinador. Usa `MODELO_MARCA`.
- `crearticulo-disenador` (iteración 3): mira la foto original de cada producto y decide el encuadre, la luz, el color y el fondo de la marca, de a 3 a la vez. Solo la llama el coordinador. Usa `MODELO_RAPIDO`, que ve imágenes.
- `crearticulo-maquetador` (iteración 4): escribe los pies de publicación de la portada, de cada sección y de cada producto, en una sola llamada. Si el modelo no responde, los arma con una plantilla. Solo la llama el coordinador. Usa `MODELO_MARCA`.

La iteración 2 no cambia la base de datos: las tablas de categorías, tags y
fichas ya estaban en la primera migración. Al desplegarla hay que publicar las
dos funciones nuevas y volver a publicar el coordinador (acciones para editar
fichas, mover productos, dar por revisadas las fichas, reintentar lo que falló y
reanudar pasos en cola). Los negocios que ya tenían la marca aprobada tienen al
Taxónomo en cola: la web pide reanudarlo sola cuando el paso lleva más de 90
segundos esperando.

La iteración 3 sí cambia la base (migración de imágenes, arriba). Al
desplegarla: aplicar la migración, publicar `crearticulo-disenador` y volver a
publicar el coordinador (acciones para aprobar una imagen, volver a la foto
original, pedir otra con un comentario, aprobar todas y dar por revisadas las
imágenes). El Diseñador no genera ni edita píxeles: la foto original queda
igual y la plantilla aplica el encuadre y los ajustes con CSS. Quitar el fondo
de la foto necesitaría un servicio de pago y queda fuera hasta aprobar su costo.

La iteración 4 no cambia la base: `piezas.pie_publicacion` y `exportaciones` ya
estaban en la primera migración. Al desplegarla hay que publicar
`crearticulo-maquetador` y volver a publicar el coordinador (acción para
registrar cada descarga con la versión de la marca). El PDF, los JPG y la hoja
de cálculo se arman en el navegador del dueño y no se suben: el bucket de fotos
solo acepta imágenes, y en `exportaciones.ruta` queda el nombre del archivo.
Los pies de la portada y de las secciones quedan en la salida del paso del
Maquetador; los de cada producto, también en su pieza.

Secretos que necesitan (Supabase → Edge Functions → Secrets):

| Secreto | Obligatorio | Para qué |
|---|---|---|
| `GEMINI_API_KEY` | Sí | La clave de Gemini de Google AI Studio. Es la misma que ya usan Pathcom y FormalIA (en Vercel del portal se llama igual), pero las funciones de Supabase no leen las variables de Vercel: hay que pegarla también aquí. |
| `MODELO_MARCA` | No | Modelo para la marca y los textos. Si falta, se usa `gemini-3-flash-preview`, el mismo de Pathcom. |
| `MODELO_RAPIDO` | No | Modelo para clasificar (desde la iteración 2). Si falta, se usa `gemini-flash-lite-latest`, el mismo de FormalIA. |

Como la clave es compartida, el gasto y los límites de Crearticulo se suman a
los de Pathcom y FormalIA en el mismo proyecto de Google AI Studio. Conviene
revisar ahí el límite de uso antes de la primera prueba.

`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya vienen en
toda función de Supabase.

Despliegue con la CLI, desde la raíz del repositorio:

```
supabase functions deploy crearticulo-coordinador --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-estratega --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-taxonomo --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-redactor --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-disenador --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-maquetador --project-ref bdwaxgeahswmaylyxjon
```

### Probar que Gemini responde

Sin guardar nada en la base: en Supabase → Edge Functions →
`crearticulo-estratega` → **Test**, elegir el rol `service_role`, método POST y
el cuerpo `{"prueba": true}`. La respuesta trae `ok`, el modelo usado y cuántos
colores propuso. Si falla, trae el error de Gemini (por ejemplo, una clave
inválida o una cuota agotada).

## 4. Auth: enlace mágico

En **Authentication → URL Configuration → Redirect URLs**, agregar la dirección
de la web de Crearticulo en Vercel (y `http://localhost:5173` para desarrollo).
La Site URL del portal se deja como está.

## 5. Vercel (proyecto gratuito)

1. En Vercel, **Add New → Project** e importar `pathrimonio/crearticulo`.
2. Dejar la carpeta raíz en la raíz del repositorio: `vercel.json` ya dice cómo
   instalar, construir y dónde queda la web (`apps/web/dist`).
3. Variables de entorno:
   - `VITE_SUPABASE_URL`: la URL del proyecto del portal.
   - `VITE_SUPABASE_ANON_KEY`: la clave pública (anon o publishable) del portal.
4. Desplegar. Sin esas variables la web abre en modo demo.

Estado (11 de diciembre de 2026): el proyecto ya existe en Vercel con el nombre
`crearticulo`, con la rama de producción `main` y las dos variables puestas.
Mientras el PR #1 no se una, `main` no tiene la web y su build falla con
"No workspaces found"; cada push a la rama del PR construye una vista previa.
