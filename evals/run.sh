#!/usr/bin/env bash
# Los evals del repo — un chequeo por criterio de aceptación de cada spec. Se corre: `evals/run.sh`
set -u

passed=0
failed=0
ok() { printf 'PASS %s\n' "$1"; passed=$((passed + 1)); }
ko() { printf 'FAIL %s\n' "$1"; failed=$((failed + 1)); }
ev() { printf '     | %s\n' "$1"; }

# Cada spec suma acá sus chequeos, una función por criterio, y los llama abajo.

cd "$(dirname "$0")/.." || exit 2
NODE="node --experimental-strip-types --no-warnings"

# ---- Spec 001 · núcleo de datos y primera alerta ----

s001_c1() {
  local out
  if out=$($NODE --test 2>&1); then ok S001-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S001-C1; ev "$out"; fi
}

# Corre un archivo de test y exige que pase.
s001_test() {
  local id="$1" file="$2" out
  if out=$($NODE --test "$file" 2>&1); then ok "$id"; ev "$file: $(printf '%s\n' "$out" | grep -E '(ℹ|#) pass ' | tr '\n' ' ')"; else ko "$id"; ev "$out"; fi
}

s001_c7() {
  local hits vals val bad=0
  hits=$(grep -rEl 'EAA[A-Za-z0-9]{20,}' src scripts db 2>/dev/null)
  if [ -n "$hits" ]; then bad=1; ev "patrón EAA en: $hits"; fi
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if grep -rqF -e "$val" src scripts db 2>/dev/null; then bad=1; ev "un valor de .env aparece en archivos versionados"; fi
    done <<< "$vals"
  fi
  if [ "$bad" = 0 ]; then ok S001-C7; ev "sin patrón EAA ni valores de .env en src/, scripts/, db/"; else ko S001-C7; fi
}

s001_c8() {
  local out rc canary="canary-no-imprimir-123"
  out=$(env -i PATH="$PATH" META_ACCESS_TOKEN="$canary" $NODE scripts/run-daily.ts 2>&1); rc=$?
  if [ "$rc" != 0 ] && printf '%s' "$out" | grep -q 'TN_STORE_ID' && ! printf '%s' "$out" | grep -qF "$canary"; then
    ok S001-C8; ev "exit $rc: $out"
  else
    ko S001-C8; ev "exit $rc"
  fi
}

s001_c9() {
  local t good=1
  [ -f db/schema.sql ] || { ko S001-C9; ev "falta db/schema.sql"; return; }
  for t in brands orders ad_days alerts; do
    grep -qiE "create table $t " db/schema.sql || { good=0; ev "falta la tabla $t"; }
    grep -qiE "alter table $t enable row level security" db/schema.sql || { good=0; ev "falta RLS en $t"; }
  done
  for t in orders ad_days alerts; do
    awk -v t="$t" 'tolower($0) ~ "create table "t" " {f=1} f && /brand_id/ {found=1} f && /^\);/ {exit} END {exit !found}' db/schema.sql || { good=0; ev "falta brand_id en $t"; }
  done
  if [ "$good" = 1 ]; then ok S001-C9; ev "4 tablas, brand_id y RLS"; else ko S001-C9; fi
}

s001_c1
s001_test S001-C2 src/connectors/tiendanube.test.ts
s001_test S001-C3 src/connectors/meta.test.ts
s001_test S001-C4 src/metrics.test.ts
s001_test S001-C5 src/alerts/spend-without-purchases.test.ts
s001_test S001-C6 src/render.test.ts
s001_c7
s001_c8
s001_c9

# ---- Spec 004 · conexión por botón y webhooks de privacidad de Tiendanube ----

s004_c1() {
  local out
  if out=$(cd workers/tiendanube && $NODE --test 2>&1); then ok S004-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S004-C1; ev "$out"; fi
}

# Corre solo el test cuyo nombre empieza con el criterio (C2..C8) y exige que pase y que no se saltee.
s004_test() {
  local id="$1" c="$2" out
  if out=$(cd workers/tiendanube && $NODE --test --test-name-pattern "^$c " src/worker.test.ts 2>&1) && printf '%s' "$out" | grep -qE '(ℹ|#) pass 1( |$)'; then
    ok "$id"; ev "test $c: $(printf '%s\n' "$out" | grep -E '(ℹ|#) (pass|fail) ' | tr '\n' ' ')"
  else ko "$id"; ev "$out"; fi
}

s004_c9() {
  local f=workers/tiendanube/wrangler.toml
  if [ ! -f "$f" ]; then ko S004-C9; ev "falta $f"; return; fi
  # Solo se permiten name, main y compatibility_date como asignaciones; lo demás son comentarios.
  if grep -vE '^[[:space:]]*(#|$)' "$f" | grep -vE '^[[:space:]]*(name|main|compatibility_date)[[:space:]]*=' | grep -q .; then ko S004-C9; ev "wrangler.toml tiene líneas con valores inesperadas"; return; fi
  if grep -qE 'EAA[A-Za-z0-9]{20,}|(SECRET|KEY|TOKEN)[A-Z_]*[[:space:]]*=[[:space:]]*"[^"]+"' "$f"; then ko S004-C9; ev "valor de secreto en wrangler.toml"; return; fi
  ok S004-C9; ev "wrangler.toml existe y solo nombra variables en comentarios"
}

s004_c1
for n in 2 3 4 5 6 7 8; do s004_test "S004-C$n" "C$n"; done
s004_c9

printf '%s pasan · %s fallan\n' "$passed" "$failed"
[ "$failed" = "0" ]
