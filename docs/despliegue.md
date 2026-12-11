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

Pendiente de aplicar (pide el sí antes):
`supabase/migrations/20261211120000_crearticulo_search_path.sql`, que fija el
`search_path` de las dos funciones de disparador que marcó el asesor de seguridad.

Qué crea:
- El schema `crearticulo` con 16 tablas, todas con RLS.
- Funciones auxiliares solo dentro de `crearticulo`.
- El bucket privado `crearticulo-fotos` (JPG, PNG y HEIC de hasta 10 MB) y dos
  políticas en `storage.objects` que solo miran ese bucket.
- Las tablas `ejecuciones`, `pasos_agente` y `marcas` en la publicación de
  Realtime, para el avance en vivo.

Qué no toca: nada del schema `public`, ni los buckets del portal, ni el alta de
usuarios (no hay disparadores en `auth.users`). Las pruebas de `tests/db`
comprueban esto en cada PR.

## 3. Edge Functions

Dos funciones, con prefijo para no chocar con las del portal:

- `crearticulo-coordinador`: la llama la web con la sesión del dueño.
- `crearticulo-estratega`: solo la llama el coordinador con la clave de servicio.

Secretos que necesitan (Supabase → Edge Functions → Secrets):

| Secreto | Para qué |
|---|---|
| `ANTHROPIC_API_KEY` | Llamar a Claude. Conviene fijar un tope de gasto mensual en la consola de Anthropic antes de la primera prueba. |
| `MODELO_MARCA` | El modelo para la marca y los textos. |
| `MODELO_RAPIDO` | El modelo para clasificar (desde la iteración 2). |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya vienen en
toda función de Supabase.

Despliegue con la CLI, desde la raíz del repositorio:

```
supabase functions deploy crearticulo-coordinador --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-estratega --project-ref bdwaxgeahswmaylyxjon
```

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
