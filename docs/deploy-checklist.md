# Lista de verificación posterior al despliegue

Marcar cada punto después de `scripts/deploy.sh all`. Detalle de cada paso en `docs/deploy.md`.

- [ ] `https://api.risvian.com/health` responde 200 con `{"ok":true}`.
- [ ] `https://api.risvian.com/api/dashboard` sin sesión responde 401 (no datos).
- [ ] `https://risvian-daily.nitido-data.workers.dev/health` responde 200 (o el `workers.dev` de la cuenta).
- [ ] `https://app.risvian.com` abre el panel; la pantalla de acceso pide el token de la marca.
- [ ] La migración `0007_purchase_value_and_decided_at.sql` estaba aplicada antes del despliegue.
- [ ] Con el token de una marca, el panel muestra datos reales: ninguna pantalla lleva el rótulo "Ejemplo"; Paid Growth y Store Conversion muestran sus números o su estado vacío; los módulos y agentes sin implementación dicen "Próximamente".
- [ ] Recargar una ruta interna del panel no da 404 (vuelve al panel).
- [ ] `https://api.risvian.com/oauth/tiendanube/callback` sin parámetros responde 400 (enlace inválido), no 404 de Cloudflare ni 500.
- [ ] `https://api.risvian.com/oauth/tiendanube/start?brand=<uuid de la marca>` redirige al diálogo de Tiendanube; al autorizar, la marca queda con una fila `tiendanube` en `brand_credentials`.
- [ ] `https://risvian-tiendanube.nitido-data.workers.dev/health` responde 200 (o el `workers.dev` de la cuenta).
- [ ] `https://api.risvian.com/oauth/meta/health` responde 200 con `{"ok":true,"service":"risvian-meta"}`.
- [ ] `https://api.risvian.com/oauth/meta/start?brand=<brand_id>` redirige a Meta.
- [ ] Tras conectar una marca de prueba, hay una fila `source = 'meta'` en `brand_credentials` y el valor de `ciphertext` no es el token.
- [ ] En el panel de Cloudflare, Workers, `risvian-meta`, Triggers: figura el cron `0 6 * * *`.
- [ ] En el portal de Tiendanube y en la app de Meta están cargadas las URLs de la sección 6 del manual.
- [ ] En el panel de Cloudflare, Workers, `risvian-daily`, Triggers: figura el cron `0 11 * * *`.
- [ ] Después de las 11:00 UTC, el aviso del día llegó por Telegram o email, y los logs del Worker no muestran errores.
- [ ] `git status` del repo no muestra `.wrangler/` ni archivos con claves.
