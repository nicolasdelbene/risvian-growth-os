---
spec: 010
type: feature
status: aprobada
agent: ambiguous-spec
depends_on: 005, 008
---

# 010 · API de la marca y panel con datos reales

## Objetivo

El panel muestra los datos reales de una marca. Un Worker de API lee la base con la clave de servicio, calcula todo con el código del núcleo y devuelve `DashboardData`; el navegador nunca toca la base ni recibe claves.

## Reglas

- Los números los calcula código en el Worker, con `src/metrics.ts` y las reglas de alertas del núcleo; el front no calcula (regla de la spec 003).
- Acceso por marca con un token de acceso propio de cada marca (cabecera `Authorization: Bearer`), guardado como hash SHA-256 en la tabla `brand_access`; nunca en claro. Sin token válido responde 401 y no consulta datos.
- El Worker solo devuelve datos de la marca del token. Test con dos marcas.
- `fetch` y repositorio inyectados; los tests no usan red.
- La clave de servicio nunca llega al navegador ni al bundle del front.
- Repo público: datos sintéticos. El `.env` real no se lee en tests.

## Alcance

- `db/migrations/0003_brand_access.sql`: tabla `brand_access` (brand_id, token_hash, created_at, revoked_at) con RLS y sin política de lectura para el rol de marca.
- `workers/api/src/auth.ts` (`hashToken`, `authenticate`), `src/dashboard.ts` (`buildDashboard(repo, brandId, range)` que arma `DashboardData` desde pedidos, anuncios y alertas con las métricas del núcleo, con el período anterior para las variaciones), `src/index.ts` (router: `GET /api/dashboard?from=&to=`, CORS restringido al origen configurado, `GET /health`), `wrangler.toml` de ejemplo.
- Reutilizar el contrato `DashboardData` de `web/src/data/contract.ts`. Donde la base aún no tiene el dato (módulos no activos, agentes, evidencias de agentes, informes), el Worker devuelve el contenido estático del fixture marcado como `source: "example"` y el panel lo rotula "ejemplo". Los KPIs, series, alertas e historial de avisos salen de datos reales.
- `web/src/data/apiProvider.ts`: `DataProvider` que llama al API con `VITE_API_URL` y el token (guardado en `sessionStorage` tras pegarlo en una pantalla de acceso mínima); si no hay `VITE_API_URL`, sigue usando `fixtureProvider`.
- Pantalla de acceso (token) con estados de error claros.

Fuera de alcance: login por email, múltiples usuarios por marca, edición desde el panel, despliegue, agentes reales detrás de las vistas de agentes.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `workers/api/` y los nuevos de `web/` pasan; `npm run build` y `typecheck` de `web/` terminan con código 0.
2. `authenticate` acepta un token válido, rechaza uno inválido, uno revocado y la ausencia de cabecera; la base guarda solo el hash.
3. Con dos marcas, el token de la marca A nunca devuelve datos de la marca B.
4. `buildDashboard` sobre un caso sintético da exactamente los KPIs esperados (ventas cobradas, gasto, eficiencia de marketing, costo por compra) y sus variaciones contra el período anterior, con `null` ante divisor cero.
5. Lo que no sale de datos reales viene marcado `source: "example"` y el panel lo rotula; lo real no lleva esa marca (test de render).
6. Sin token válido el Worker responde 401 sin consultar el repositorio (spy).
7. El bundle de `web/` no contiene `SUPABASE_SERVICE_KEY` ni ningún valor con forma de clave (eval sobre `web/dist`).
8. `apiProvider` carga `DashboardData` válido contra un fetch fake y muestra el estado de error ante 401 o falla de red; sin `VITE_API_URL` usa el fixture.
9. CORS: solo el origen configurado recibe `Access-Control-Allow-Origin`.

## Capability changes

Agrega `brand-api` y modifica `brand-dashboard` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Aplicar la migración, crear el token de acceso y desplegar lo hace la persona.
