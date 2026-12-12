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

También aplicada el 2026-12-11 (US-CRE-21, versión `20261211174218`,
`20261211174218_crearticulo_productos_comerciales.sql`):
agrega a `productos` las columnas `es_comercial`, `marca_modelo` y
`enlace_oficial` (solo productos, enlace https), crea la tabla
`imagenes_encontradas` (fotos encontradas con su página de origen; el dueño
solo las mira y decide por el coordinador), suma `imagen_encontrada` a las
entidades de `aprobaciones` y deja que el bucket acepte WEBP. La descripción de
cada producto usa la columna `notas_dueno`, que ya existía.

También aplicada el 2026-12-11 (US-CRE-22, versión `20261211234619`,
`20261211234619_crearticulo_calificaciones.sql`): crea la tabla
`calificaciones_de_pieza`, donde el dueño califica de 1 a 5 qué tan convincente
le parece cada pieza por plataforma (por formato y estructura). Solo el dueño ve
y cambia sus notas. La función `estructuras_del_rubro(negocio)` le devuelve los
promedios de otros negocios de su mismo rubro, sin sus propias notas y solo en
los grupos con notas de al menos 3 negocios distintos, para que nadie pueda leer
las de otro.

Qué crea:
- El schema `crearticulo` con 21 tablas, todas con RLS (incluye `imagenes_encontradas`, `escenas`, `costos_api` y `calificaciones_de_pieza`). `costos_api` guarda una fila por llamada a Gemini (textos, escenas) o Tavily con su costo en dólares; el dueño solo lee lo suyo y escriben los agentes.
- Funciones auxiliares solo dentro de `crearticulo`.
- El bucket privado `crearticulo-fotos` (JPG, PNG y HEIC de hasta 10 MB) y dos
  políticas en `storage.objects` que solo miran ese bucket.
- Las tablas `ejecuciones`, `pasos_agente` y `marcas` en la publicación de
  Realtime, para el avance en vivo, y `piezas` desde la iteración 3.
- Iteración 3 (`20261211163741_crearticulo_imagenes.sql`, aplicada): la columna
  `piezas.composicion` (encuadre, luz, color y fondo de cada imagen), dos
  índices, la plantilla `catalogo-producto` y `piezas` en Realtime.
- Correcciones de imagen (`20261211171953_crearticulo_correcciones_imagen.sql`,
  aplicada): la tabla `correcciones_imagen`. Cada vez que el dueño aprueba
  una imagen, vuelve a su foto original o pide otra con un comentario, queda
  una fila con la sección y el tipo del producto. El dueño solo la lee; la
  escribe el coordinador.
- Maquetas e insignias (`20261212012000_crearticulo_maquetas_e_insignias.sql`):
  la columna `productos.insignia` (de 1 a 24 letras), la tabla
  `maquetas_de_flyer` (solo la estructura de un flyer descargado, sin fotos ni
  textos; un disparador borra cualquier otra clave) con la función
  `maquetas_del_rubro`, que solo responde cuando hay maquetas de 3 negocios
  distintos del rubro sin contar el propio, y la tabla `inspiraciones_web`
  (estructuras leídas de flyers de internet por rubro, 30 días), que solo lee
  la clave de servicio. Pasa a 23 tablas.
- Formato de escenas (`20261212041500_crearticulo_formato_de_escenas.sql`):
  tres columnas en `escenas`: `formato` (catalogo, post, ficha o historia;
  las de antes quedan como catalogo), `estilo` (ambiente, estudio, oferta o
  fondo_limpio) y `tamano` (1K, 2K o 4K, vacío si el modelo solo hace 1K).
- Dirección de fotografía (`20261212081500_crearticulo_direccion_de_fotografia.sql`):
  `marcas.estilo_fotografico` (el estilo del catálogo que fija el director de
  fotografía) y en `escenas` la revisión de fidelidad (`fiel`, `aviso`) y la
  escena de referencia (`estilo_de`). Va después de la de formato de escenas.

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
- `crearticulo-buscador` (US-CRE-21): para cada producto marcado como de marca comercial, lee la página del producto en el sitio de la marca (la que pegó el dueño o, si existe la clave de Tavily, la que encuentra con la marca y el modelo), propone sus fotos con la fuente (las de la página y las que Tavily trae de cada resultado, siempre con su página de origen) y pasa sus datos al Redactor, que los marca por confirmar. Corre junto al Taxónomo; las fichas esperan a los dos. Solo la llama el coordinador. Usa `MODELO_RAPIDO`. Solo pide direcciones https públicas, sigue 3 redirecciones como mucho y no baja páginas de más de 2 MB ni fotos de más de 10 MB.
- `crearticulo-maquetador` (iteración 4): escribe los pies de publicación de la portada, de cada sección y de cada producto, en una sola llamada. Si el modelo no responde, los arma con una plantilla. Solo la llama el coordinador. Usa `MODELO_MARCA`.
- `crearticulo-escenas`: la llama la web con la sesión del dueño. Pone el producto en una escena con un modelo de imagen de Gemini y la clave de pago, con la foto real (o su recorte) como referencia. El pedido puede decir dónde se va a usar (`formato`: catalogo, post, ficha o historia); de ahí salen la proporción que se le pide a Gemini (1:1, 4:5 o 9:16, en vez de recortar después) y el estilo de foto (ambiente del rubro, póster de estudio sobre podio, foto de oferta o fondo limpio para flyer, con el espacio para el texto libre). El dueño no elige estilos. Cada nivel pide un tamaño: Rápido 1K (su modelo no hace otro), Detallado 1K y Máximo 2K (Google cobra lo mismo que 1K). Un secreto `TAMANO_ESCENAS_<NIVEL>` (1K, 2K o 4K) lo cambia; Detallado en 2K cuesta US$ 0.101 en vez de 0.067. Si Gemini rechaza el tamaño, pide otra vez en 1K. Anota el costo real en `costos_api`: la imagen según su tamaño, más los tokens de la foto y las instrucciones. Antes de la primera escena de una marca aprobada, el director de fotografía (Gemini con la clave gratuita, agente `director_de_fotografia`) mira una foto por producto (hasta 6) y fija un estilo para todo el catálogo: fondo, luz, sombras, encuadre y tonos; queda en `marcas.estilo_fotografico` y lo usan todas las escenas. La primera escena que el dueño aprobó de otro producto (usada en una imagen del catálogo o como foto) va como segunda imagen de referencia de estilo. Al terminar, la revisión de fidelidad (clave gratuita, agente `fidelidad`) compara la foto original con la escena y guarda en `escenas.fiel` y `escenas.aviso` si el producto cambió; la tarjeta de escenas muestra el aviso. Si el director o la revisión fallan, la escena sigue sin ellos.
- `crearticulo-inspiracion`: la llama la web con la sesión del dueño. Busca en Tavily los flyers mejor posicionados del rubro (1 crédito, US$ 0.008 por búsqueda, 3 búsquedas al día por negocio), baja hasta 4 imágenes solo en memoria y Gemini con la clave gratis lee su estructura. No guarda fotos, textos ni logos: solo la estructura, en caché 30 días por rubro. Sin `TAVILY_API_KEY` responde que la búsqueda no está disponible.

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

Correcciones por tipo de producto: el coordinador guarda cada decisión del
dueño sobre una imagen en `correcciones_imagen`, y el Diseñador lee las de la
misma sección (o, si no hay, las de todos sus productos o servicios) como
preferencias para las siguientes imágenes. Al desplegarlas: aplicar la
migración, publicar `crearticulo-disenador` y volver a publicar el coordinador.
Primero la migración: sin la tabla, el Diseñador nuevo falla al leerla.

La iteración 4 no cambia la base: `piezas.pie_publicacion` y `exportaciones` ya
estaban en la primera migración. Al desplegarla hay que publicar
`crearticulo-maquetador` y volver a publicar el coordinador (acción para
registrar cada descarga con la versión de la marca). El PDF, los JPG y la hoja
de cálculo se arman en el navegador del dueño y no se suben: el bucket de fotos
solo acepta imágenes, y en `exportaciones.ruta` queda el nombre del archivo.
Los pies de la portada y de las secciones quedan en la salida del paso del
Maquetador; los de cada producto, también en su pieza.

US-CRE-21 cambia la base (migración pendiente, arriba). Al desplegarla:
aplicar la migración, publicar `crearticulo-buscador` y volver a publicar el
coordinador (acción para usar o descartar una foto encontrada, que copia la
elegida al bucket como foto ilustrativa), el Taxónomo (ahora espera también a
las búsquedas antes de abrir las fichas), el Redactor (usa los datos de la
página) y el Diseñador (diseña con la foto de la marca que aprobó el dueño).
No se usa la búsqueda de Google integrada en Gemini: sus condiciones no dejan
guardar lo encontrado ni seguir sus enlaces para leer las páginas.

Secretos que necesitan (Supabase → Edge Functions → Secrets):

| Secreto | Obligatorio | Para qué |
|---|---|---|
| `GEMINI_API_KEY` | Sí | La clave de Gemini de Google AI Studio. Es la misma que ya usan Pathcom y FormalIA (en Vercel del portal se llama igual), pero las funciones de Supabase no leen las variables de Vercel: hay que pegarla también aquí. |
| `MODELO_MARCA` | No | Modelo para la marca y los textos. Si falta, se usa `gemini-3-flash-preview`, el mismo de Pathcom. |
| `MODELO_RAPIDO` | No | Modelo para clasificar (desde la iteración 2). Si falta, se usa `gemini-flash-lite-latest`, el mismo de FormalIA. |
| `TAVILY_API_KEY` | No | Clave de Tavily (US-CRE-21): con la marca y el modelo busca la página y las fotos de un producto de marca cuando el dueño no pegó el enlace. Un pedido básico por producto (1 crédito, US$ 0.008; Tavily regala 1000 créditos al mes). Sin esta clave, el Buscador solo lee el enlace que pegó el dueño. |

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
supabase functions deploy crearticulo-buscador --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-referencia --project-ref bdwaxgeahswmaylyxjon
supabase functions deploy crearticulo-inspiracion --project-ref bdwaxgeahswmaylyxjon
```

### Probar que Gemini responde

Sin guardar nada en la base: en Supabase → Edge Functions →
`crearticulo-estratega` → **Test**, elegir el rol `service_role`, método POST y
el cuerpo `{"prueba": true}`. La respuesta trae `ok`, el modelo usado y cuántos
colores propuso. Si falla, trae el error de Gemini (por ejemplo, una clave
inválida o una cuota agotada).

## 4. Auth: correo y contraseña

Por ahora la pantalla de ingreso ofrece solo **correo y contraseña**: entrar,
crear cuenta (8 caracteres como mínimo) y "¿Olvidaste tu contraseña?". El portal
ya usa este proveedor, así que funciona sin cambios. Quien antes entraba con
enlace puede elegir una contraseña desde "¿Olvidaste tu contraseña?". Si
"Confirm email" está activo, al crear la cuenta llega un correo para
confirmarla.

**Continuar con Google** y el **enlace por correo** están programados pero
apagados en `CAMINOS_DE_INGRESO` (`apps/web/src/servicio/acceso.ts`). Para
volver a mostrarlos, cambiar a `true` y publicar. Google además aparece solo
cuando el proveedor está activo en Supabase (la web lee `/auth/v1/settings`).

Los correos de confirmación y de recuperación usan las plantillas del proyecto
del portal (Authentication → Emails).

### Pasos en el panel (los hace el dueño del proyecto)

1. **Redirect URLs (necesario ya).** En Supabase, **Authentication → URL
   Configuration → Redirect URLs**, agregar `https://crearticulo.vercel.app/**`
   (y `http://localhost:5173/**` para desarrollo). La Site URL del portal se
   deja como está. Sin esto, los correos de confirmación y de recuperación de
   contraseña devuelven al portal en vez de a Crearticulo.

Solo cuando se encienda Google:

2. **Credenciales de Google.** En Google Cloud Console:
   1. **APIs & Services → OAuth consent screen**: tipo External, nombre
      Crearticulo, correo de soporte. Alcances: `openid`, `email`, `profile`
      (no piden verificación). Al terminar, **Publish app** para que entre
      cualquier cuenta y no solo las de prueba.
   2. **Credentials → Create credentials → OAuth client ID**, tipo Web
      application.
      - Authorized JavaScript origins: `https://crearticulo.vercel.app`
      - Authorized redirect URIs:
        `https://bdwaxgeahswmaylyxjon.supabase.co/auth/v1/callback`
   3. Copiar el Client ID y el Client secret.
3. **Proveedor Google en Supabase.** **Authentication → Sign In / Providers →
   Google**: activarlo y pegar el Client ID y el Client secret. Guardar.
4. Poner `google: true` en `CAMINOS_DE_INGRESO` y publicar: el botón
   "Continuar con Google" aparece. El portal no cambia: no tiene botón de Google.

Mientras tanto, para probar la pantalla sin Supabase: `/?ingreso` en modo demo
(`?ingreso=confirmar` simula la confirmación de correo, `?ingreso=nueva` el
enlace para cambiar la contraseña y `?ingreso=todo` muestra también Google y el
enlace).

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

## Publicar en GitHub Pages (preparado, sin activar)

El flujo `.github/workflows/pages.yml` publica la web en
`https://pathrimonio.github.io/crearticulo/`. Solo corre cuando alguien lo lanza
a mano: ningún push lo dispara, y Vercel sigue igual que antes.

Qué hace: arma la web con la dirección `/crearticulo/` (`VITE_BASE`), copia
`index.html` como `404.html` para que una dirección que no existe muestre la
app, y la publica con `actions/upload-pages-artifact` y `actions/deploy-pages`.
El modo demo funciona igual: `https://pathrimonio.github.io/crearticulo/?demo`.

### Pasos para activarlo (los hace el dueño del repositorio)

1. En GitHub, abrir el repositorio y entrar a **Settings → Pages**. En
   **Build and deployment → Source**, elegir **GitHub Actions**.
2. En **Settings → Secrets and variables → Actions → Variables**, crear dos
   variables (no secretos, porque las dos son públicas y viajan en la web):
   `VITE_SUPABASE_URL` (la URL del proyecto) y `VITE_SUPABASE_ANON_KEY` (la
   clave anónima o publicable). Sin ellas la web abre siempre en modo demo.
3. En **Actions → Publicar en GitHub Pages**, tocar **Run workflow** sobre
   `main`. Al terminar, la dirección queda en el resumen del flujo.

### Qué hay que cambiar fuera del repositorio

- **Supabase → Authentication → URL Configuration → Redirect URLs**: agregar
  `https://pathrimonio.github.io/crearticulo/**`. Sin esto, el enlace para
  confirmar la cuenta, el de recuperar la contraseña y la vuelta desde Google
  llevan a la dirección principal (Site URL) en vez de a GitHub Pages. El
  ingreso con usuario y contraseña funciona sin este cambio. El proyecto es
  el mismo del portal, así que conviene no tocar la Site URL.
- **Funciones de Supabase (CORS)**: no hace falta cambiar nada. Responden con
  `Access-Control-Allow-Origin: *` (`supabase/functions/_shared/http.ts`).
- **Google (consola de OAuth)**: no hace falta cambiar nada. Google vuelve a
  Supabase, no a la web.
- **Claves de las funciones** (Gemini, Tavily y las demás): siguen en los
  Secrets de Supabase. No cambian con la dirección de la web.
