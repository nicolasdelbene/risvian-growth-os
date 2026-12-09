#!/usr/bin/env bash
# Uso: scripts/deploy.sh <api|daily|tiendanube|meta|web|all> [--dry-run]
# Con --dry-run imprime el plan y no llama a wrangler ni a npm. Requiere `wrangler` en el PATH.
# Variables no secretas obligatorias, por pieza (los secretos van con `wrangler secret put`, ver docs/deploy.md):
#   api: SUPABASE_URL · daily: SUPABASE_URL (EMAIL_FROM opcional) · tiendanube: SUPABASE_URL · meta: META_APP_ID y SUPABASE_URL
#   web: VITE_API_URL (URL pública del API; sin ella el panel saldría con datos de ejemplo)
set -u
cd "$(dirname "$0")/.." || exit 2

piece="${1:-}"; dry=0
if [ "${2:-}" = "--dry-run" ]; then dry=1; elif [ -n "${2:-}" ]; then echo "opción desconocida: $2" >&2; exit 2; fi
case "$piece" in
  all) list="api daily tiendanube meta web" ;;
  api|daily|tiendanube|meta|web) list="$piece" ;;
  *) echo "uso: scripts/deploy.sh <api|daily|tiendanube|meta|web|all> [--dry-run]" >&2; exit 2 ;;
esac

required() {
  case "$1" in
    api|daily|tiendanube) echo SUPABASE_URL ;;
    meta) echo META_APP_ID SUPABASE_URL ;;
    web) echo VITE_API_URL ;;
  esac
}

missing=0
for p in $list; do
  for v in $(required "$p"); do
    if [ -z "${!v:-}" ]; then echo "falta la variable obligatoria $v (pieza $p)" >&2; missing=1; fi
  done
done
[ "$missing" = 0 ] || exit 1

for p in $list; do
  if [ "$p" = web ]; then cfg=web/wrangler.toml; else cfg="workers/$p/wrangler.toml"; fi
  args=(); shown=""
  if [ "$p" != web ]; then
    for v in $(required "$p"); do args+=(--var "$v:${!v}"); shown="$shown --var $v:<valor>"; done
  fi
  if [ "$p" = daily ] && [ -n "${EMAIL_FROM:-}" ]; then args+=(--var "EMAIL_FROM:$EMAIL_FROM"); shown="$shown --var EMAIL_FROM:<valor>"; fi
  if [ "$dry" = 1 ]; then
    [ "$p" = web ] && echo "[web] build: (cd web && npm ci && npm run build) con VITE_API_URL=<valor>"
    echo "[$p] wrangler deploy --config $cfg$shown"
    continue
  fi
  if [ "$p" = web ]; then (cd web && npm ci && npm run build) || exit 1; fi
  wrangler deploy --config "$cfg" ${args[@]+"${args[@]}"} || exit 1
done
[ "$dry" = 1 ] && echo "plan: $list (sin desplegar)"
exit 0
