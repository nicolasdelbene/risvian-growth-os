---
spec: 012
type: feature
status: aprobada
agent: complete-spec
depends_on: 009, 010, 004, 007
---

# 012 · Despliegue en Cloudflare

## Objetivo

Dejar listo todo lo necesario para publicar el panel y los Workers en Cloudflare (plan gratis) con comandos repetibles y un manual paso a paso. Esta spec prepara; no despliega: la cuenta, los secretos y el dominio los pone la persona.

## Reglas

- Todo en Cloudflare: panel como Worker con assets estáticos (o Pages, lo que indique la documentación vigente consultada), Workers para `api`, `daily`, `tiendanube` y `meta`.
- Cero secretos en el repo: se cargan con `wrangler secret put` y los nombres están listados, sin valores.
- Un solo comando por pieza y un comando que muestra el plan sin desplegar (`--dry-run`).
- Dominios previstos: `app.risvian.com` (panel), `api.risvian.com` (API y conexión de Tiendanube y Meta). Configurables.
- Todo se verifica sin credenciales de Cloudflare: los chequeos son estáticos.
- Repo público.

## Alcance

- `wrangler.toml` completo y sin secretos en cada Worker (`workers/api`, `workers/daily`, `workers/tiendanube`, `workers/meta`) y `web/wrangler.toml` para el panel, con rutas, variables no secretas y cron del proceso diario.
- `scripts/deploy.sh <pieza|all> [--dry-run]`: construye (`web`) y ejecuta `wrangler deploy`; con `--dry-run` imprime el plan y no llama a Cloudflare; sale con código distinto de 0 si falta una variable obligatoria.
- `docs/deploy.md`: manual en orden y en lenguaje simple: cuenta y plan, `wrangler login`, secretos de cada Worker (tabla pieza → nombre del secreto → de dónde sale), dominios, URLs a cargar en el portal de Tiendanube y en la app de Meta, aplicar las migraciones, verificación posterior con `/health`.
- `docs/deploy-checklist.md`: lista de verificación posterior (qué abrir y qué debe verse).
- Documentación vigente de Cloudflare consultada y citada con URL en `docs/research/`; lo que no quede claro, declarado como abierto.

Fuera de alcance: ejecutar el despliegue, crear la cuenta, comprar dominios, CI/CD automático.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Cada Worker tiene `wrangler.toml` con nombre, `main`, `compatibility_date` y sin valores de secretos (patrones de clave, tokens y asignaciones a nombres `*SECRET*|*TOKEN*|*KEY*`).
2. `workers/daily/wrangler.toml` declara el cron; `web/wrangler.toml` apunta al directorio de assets de build.
3. `scripts/deploy.sh all --dry-run` sale con 0 y lista las 5 piezas sin invocar `wrangler` (el eval lo comprueba con un `wrangler` falso en `PATH` que falla si se lo llama).
4. `scripts/deploy.sh` sin la variable obligatoria sale distinto de 0 con mensaje claro y sin imprimir valores.
5. `docs/deploy.md` menciona los secretos de cada Worker y cada uno existe como nombre en su `wrangler.toml`/código (el eval cruza ambos).
6. `docs/research/` trae la URL de la documentación consultada de Cloudflare.
7. Ningún archivo versionado contiene valores de `.env`.

## Capability changes

Sin cambios de capacidades (spec de operación).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`.
