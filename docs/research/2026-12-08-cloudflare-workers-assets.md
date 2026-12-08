# Cloudflare: panel como Worker con assets estáticos, rutas y dominios

Fecha: 2026-12-08. Consultado en la documentación pública de Cloudflare; no se llamó a la API ni se desplegó.

## Fuentes

- Assets estáticos en Workers: https://developers.cloudflare.com/workers/static-assets/
- Dominios personalizados: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- Routes: https://developers.cloudflare.com/workers/configuration/routing/routes/

## Lo que dicen las fuentes

- `[assets] directory = "./dist"` es la carpeta que `wrangler deploy` sube. `not_found_handling = "single-page-application"` devuelve 200 con `index.html` para lo que no es un archivo.
- Dominio personalizado: `[[routes]]` con `pattern = "<host>"` y `custom_domain = true`; apunta todas las rutas del host al Worker y crea DNS y certificado.
- Route: `[[routes]]` con `pattern = "<host>/<ruta>/*"` y `zone_name = "<zona>"`; el `*` solo vale al final. Gana el patrón más específico.

## Decisión de esta spec

- Panel: Worker con assets (no Pages), con `custom_domain` en `app.risvian.com`.
- `api`, `tiendanube` y `meta` comparten `api.risvian.com` con routes por ruta.

## Abierto

- ❓ La página de assets consultada no dice si Cloudflare recomienda Workers sobre Pages para proyectos nuevos; se eligió Workers porque la spec lo admite y unifica herramienta y comando.
- ❓ La documentación consultada no cubre los límites del plan gratis (cantidad de Workers y de crons por cuenta); no verificado.
