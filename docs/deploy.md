# Cómo publicar Risvian en Cloudflare

Cinco piezas, todas en Cloudflare (plan gratis alcanza para empezar):

| Pieza | Qué es | Dónde queda |
|---|---|---|
| `web` | el panel (archivos estáticos) | `app.risvian.com` |
| `api` | los datos del panel y el ingreso por email | `api.risvian.com/api/*`, `/auth/*` y `/health` |
| `tiendanube` | conexión de Tiendanube y webhooks | `api.risvian.com/oauth/tiendanube/*` y `/webhooks/tiendanube/*` |
| `meta` | conexión de Meta y renovación diaria del token (cron 06:00 UTC) | `api.risvian.com/oauth/meta/*`; `/health` en `/oauth/meta/health` y en su `workers.dev` |
| `daily` | el proceso diario (corre solo, 11:00 UTC) | sin dirección pública salvo `/health` en su `workers.dev` |

Los dominios (`app.risvian.com`, `api.risvian.com`) son los previstos. Para cambiarlos: editar `routes`, `ALLOWED_ORIGIN` y `REDIRECT_URI` en los `wrangler.toml`.

Documentación de Cloudflare consultada: `docs/research/2026-12-08-cloudflare-workers-assets.md`.

## 1. Cuenta y herramienta

1. Crear la cuenta en https://dash.cloudflare.com/sign-up (plan Free).
2. Agregar el dominio `risvian.com` a la cuenta y apuntar sus nameservers a Cloudflare (los routes de `api` necesitan que la zona esté en la cuenta).
3. Instalar la herramienta: `npm install -g wrangler`.
4. Iniciar sesión: `wrangler login`.
5. Anotar el subdominio `workers.dev` de la cuenta (`wrangler whoami` lo muestra).

## 2. Base de datos

Aplicar las migraciones de `db/migrations/` en orden (`0001_init.sql`, `0002_credentials_and_sent.sql`, `0003_brand_access.sql`, …; los agentes del proceso diario y las rutas `/api/recommendations` necesitan `0006_recommendations.sql`; el código de la spec 021 escribe `ad_days.purchase_value` y `recommendations.decided_at`, así que `0007_purchase_value_and_decided_at.sql` va aplicada **antes** de desplegar: sin ella fallan la sincronización de Meta y las decisiones del panel) en el SQL editor de Supabase o con `supabase db push`. Anotar la URL del proyecto (`SUPABASE_URL`) y la clave de servicio.

## 3. Secretos

Se cargan una vez por Worker, con `wrangler secret put <NOMBRE> --config <archivo>` (pide el valor por teclado; no queda en el repo ni en el historial). La lista de nombres, sin valores:

| Pieza | Secreto | De dónde sale |
|---|---|---|
| api | SUPABASE_SERVICE_KEY | Supabase, Project Settings, API, clave de servicio |
| api | SUPABASE_PUBLISHABLE_KEY | Supabase, Project Settings, API Keys, clave publicable (`sb_publishable_...`); la usa solo el Worker para el ingreso por email |
| api | AUTH_REDIRECT_URL | la URL del panel adonde vuelve el enlace del email (`https://app.risvian.com/`); la misma que se carga en Supabase Auth |
| daily | SUPABASE_SERVICE_KEY | la misma clave de Supabase |
| daily | CRED_ENC_KEY | clave propia de 32 bytes en base64 (`openssl rand -base64 32`); la misma con la que se cifran las credenciales de las marcas |
| daily | TELEGRAM_BOT_TOKEN | @BotFather en Telegram |
| daily | RESEND_API_KEY | panel de Resend, API Keys |
| daily | ANTHROPIC_API_KEY | consola de Anthropic, API Keys (informe semanal y redacción de los agentes del proceso diario con IA; sin ella usan la plantilla) |
| tiendanube | TN_CLIENT_ID | portal de socios de Tiendanube, datos de la app |
| tiendanube | TN_CLIENT_SECRET | portal de socios de Tiendanube, datos de la app |
| tiendanube | TOKEN_ENC_KEY | la misma clave de 32 bytes en base64 que `CRED_ENC_KEY` de `daily` (el proceso diario descifra lo que guarda este Worker) |
| tiendanube | SUPABASE_SERVICE_KEY | la misma clave de Supabase |
| meta | META_APP_SECRET | developers.facebook.com, la app, Configuración básica |
| meta | STATE_SECRET | texto aleatorio largo (`openssl rand -base64 32`) |
| meta | TOKEN_KEY | clave propia de 32 bytes en base64 (`openssl rand -base64 32`); la misma que `CRED_ENC_KEY` de `daily`, para que el proceso diario lea el token que guarda el botón |
| meta | SUPABASE_SERVICE_KEY | la misma clave de servicio de Supabase (el token queda en `brand_credentials`) |

Ejemplo:

```
wrangler secret put SUPABASE_SERVICE_KEY --config workers/daily/wrangler.toml
```

Si el Worker todavía no existe, `wrangler secret put` ofrece crearlo. `daily` ya está desplegado a mano como `risvian-daily` en `risvian-daily.nitido-data.workers.dev`: sus secretos se cargaron así, y se redespliega con el mismo `scripts/deploy.sh daily`.

## 4. Variables que no son secretas

Las pasa `scripts/deploy.sh` con `--var NOMBRE:valor`, leídas del entorno. No se escriben en ningún archivo del repo.

| Pieza | Variable | Valor |
|---|---|---|
| api | SUPABASE_URL | URL del proyecto de Supabase |
| daily | SUPABASE_URL | la misma URL |
| tiendanube | SUPABASE_URL | la misma URL |
| daily | EMAIL_FROM | remitente verificado en Resend (opcional) |
| meta | META_APP_ID | id de la app de Meta |
| meta | SUPABASE_URL | la misma URL |
| web | VITE_API_URL | `https://api.risvian.com` (se incorpora al construir el panel; sin ella el panel muestra datos de ejemplo) |

Ya fijadas en el `wrangler.toml`: `ALLOWED_ORIGIN` (`https://app.risvian.com`) en `api`, `REDIRECT_URI` (`https://api.risvian.com/oauth/meta/callback`) en `meta`.

## 5. Publicar

Ver el plan sin desplegar:

```
export SUPABASE_URL=... META_APP_ID=... VITE_API_URL=https://api.risvian.com
scripts/deploy.sh all --dry-run
```

Publicar una pieza o todas (`api`, `daily`, `tiendanube`, `meta`, `web`, `all`):

```
scripts/deploy.sh api
scripts/deploy.sh all
```

Si falta una variable obligatoria, el script termina con error y dice cuál falta (nunca imprime valores). Antes de la primera publicación de `api`, `tiendanube` y `meta`, la zona `risvian.com` tiene que estar en la cuenta (paso 1). El panel crea el dominio `app.risvian.com` solo.

La carpeta `.wrangler/` que crea la herramienta queda fuera del repo (`.gitignore`).

## 6. URLs a cargar en otros portales

| Dónde | Campo | URL |
|---|---|---|
| Portal de socios de Tiendanube | URL de redirección (callback) | `https://api.risvian.com/oauth/tiendanube/callback` |
| Portal de socios de Tiendanube | Webhooks de privacidad: store-redact | `https://api.risvian.com/webhooks/tiendanube/store-redact` |
| Portal de socios de Tiendanube | Webhooks de privacidad: customers-redact | `https://api.risvian.com/webhooks/tiendanube/customers-redact` |
| Portal de socios de Tiendanube | Webhooks de privacidad: customers-data-request | `https://api.risvian.com/webhooks/tiendanube/customers-data-request` |
| App de Meta, Facebook Login | URI de redireccionamiento de OAuth válidos | `https://api.risvian.com/oauth/meta/callback` |
| Supabase, Authentication, URL Configuration | Redirect URLs | `https://app.risvian.com/` (igual a `AUTH_REDIRECT_URL`) |

La de Meta tiene que ser idéntica a `REDIRECT_URI`.

Para conectar una marca a Tiendanube se le da el enlace `https://api.risvian.com/oauth/tiendanube/start?brand=<uuid de la marca>`: lleva al diálogo de Tiendanube con un `state` firmado que vence a los 10 minutos, y al autorizar el token queda cifrado en `brand_credentials`. Sin `state` válido el callback responde 400.

## 7. Verificar

Seguir `docs/deploy-checklist.md`. La primera prueba es `https://api.risvian.com/health`: responde `{"ok":true}`.

## Abierto

- ❓ El botón de Meta se arma con `?brand=<brand_id>` (el id de la marca en `brands`). La fila de `brand_credentials` nace con `store_or_account_id` vacío: la cuenta publicitaria se carga aparte hasta que una spec la resuelva.
- ❓ `api`, `daily`, `meta` y `tiendanube` responden `/health`, pero la ruta `api.risvian.com/health` es de `api`: el de `tiendanube` se verifica en su `workers.dev`; el de `meta` en `api.risvian.com/oauth/meta/health`.
- ❓ Si el plan gratis alcanza para los cuatro Workers y el cron de `meta` (límite de crons por cuenta) no se verificó con la cuenta real.
