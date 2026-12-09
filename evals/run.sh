#!/usr/bin/env bash
# Los evals del repo — un chequeo por criterio de aceptación de cada spec. Se corre: `evals/run.sh`
set -u

passed=0
failed=0
passed_ids=" "
failed_ids=" "
ok() { printf 'PASS %s\n' "$1"; passed=$((passed + 1)); passed_ids="$passed_ids$1 "; }
ko() { printf 'FAIL %s\n' "$1"; failed=$((failed + 1)); failed_ids="$failed_ids$1 "; }
ev() { printf '     | %s\n' "$1"; }

# Cada spec suma acá sus chequeos, una función por criterio, y los llama abajo.

cd "$(dirname "$0")/.." || exit 2
NODE="node --experimental-strip-types --no-warnings"

# ---- Spec 001 · núcleo de datos y primera alerta ----

s001_c1() {
  local out
  if out=$($NODE --test 'src/**/*.test.ts' 2>&1); then ok S001-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S001-C1; ev "$out"; fi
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
  local t good=1 sql=db/migrations/0001_init.sql # spec 005: las migraciones reemplazan a db/schema.sql
  [ -f "$sql" ] || { ko S001-C9; ev "falta $sql"; return; }
  for t in brands orders ad_days alerts; do
    grep -qiE "create table $t " "$sql" || { good=0; ev "falta la tabla $t"; }
    grep -qiE "alter table $t enable row level security" "$sql" || { good=0; ev "falta RLS en $t"; }
  done
  for t in orders ad_days alerts; do
    awk -v t="$t" 'tolower($0) ~ "create table "t" " {f=1} f && /brand_id/ {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta brand_id en $t"; }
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

# ---- Spec 002 · envío del aviso diario ----

# Corre un archivo de test (filtrado por nombre si hay patrón) y exige que pasen exactamente `n` tests.
s002_test() {
  local id="$1" file="$2" n="$3" pat="${4:-}" out rc pass
  if [ -n "$pat" ]; then out=$($NODE --test --test-name-pattern="$pat" "$file" 2>&1); else out=$($NODE --test "$file" 2>&1); fi
  rc=$?
  pass=$(printf '%s\n' "$out" | sed -n -E 's/^(ℹ|#) pass ([0-9]+)$/\2/p')
  if [ "$rc" = 0 ] && [ "$pass" = "$n" ]; then ok "$id"; ev "$file${pat:+ [$pat]}: pass $pass"; else ko "$id"; ev "rc=$rc pass=$pass esperado=$n"; ev "$out"; fi
}

s002_c1() {
  local out
  if out=$($NODE --test src/delivery/*.test.ts 2>&1); then ok S002-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S002-C1; ev "$out"; fi
}

s002_c9() {
  local good=1 v
  grep -qxF '/data/' .gitignore || { good=0; ev "/data/ no está en .gitignore"; }
  for v in TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID RESEND_API_KEY EMAIL_FROM EMAIL_TO; do
    grep -qE "^$v=\$" .env.example 2>/dev/null || { good=0; ev "falta $v en .env.example"; }
  done
  git check-ignore -q data/sent.json || { good=0; ev "data/sent.json no queda ignorado"; }
  if [ "$good" = 1 ]; then ok S002-C9; ev "/data/ ignorado y 5 variables en .env.example"; else ko S002-C9; fi
}

s002_c1
s002_test S002-C2 src/delivery/telegram.test.ts 2
s002_test S002-C3 src/delivery/email.test.ts 2
s002_test S002-C4 src/delivery/notifier.test.ts 2 'respaldo|fallan todos'
s002_test S002-C5 src/delivery/notifier.test.ts 1 'no reenvía'
s002_test S002-C6 src/delivery/daily.test.ts 1 'sin --send'
s002_test S002-C7 src/delivery/notifier.test.ts 1 'texto null'
s002_test S002-C8 src/delivery/secrets.test.ts 3
s002_c9

# ---- Spec 005 · persistencia de datos por marca ----

s005_c1() {
  local out
  if out=$($NODE --test src/repo/*.test.ts src/sync.test.ts 2>&1); then ok S005-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S005-C1; ev "$out"; fi
}

s005_c6() {
  local sql=db/migrations/0001_init.sql t good=1 n
  [ -f "$sql" ] || { ko S005-C6; ev "falta $sql"; return; }
  for t in brands orders ad_days alerts sync_runs; do
    grep -qiE "^create table $t " "$sql" || { good=0; ev "falta la tabla $t"; }
    grep -qiE "^alter table $t enable row level security;" "$sql" || { good=0; ev "falta RLS en $t"; }
    n=$(grep -ciE "^create policy [a-z_]+ on $t\$" "$sql")
    [ "$n" = 1 ] || { good=0; ev "$t tiene $n políticas, se esperaba 1"; }
    awk -v t="$t" 'tolower($0) ~ "^create table "t" " {f=1} f && /brand_id/ {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta brand_id en $t"; }
  done
  [ ! -e db/schema.sql ] || { good=0; ev "db/schema.sql debería estar eliminado"; }
  if [ "$good" = 1 ]; then ok S005-C6; ev "5 tablas con brand_id, RLS y una política cada una"; else ko S005-C6; fi
}

s005_c7() {
  local hits bad=0 vals val files
  files=$(git ls-files 2>/dev/null | grep -v '^evals/run.sh$')
  hits=$(printf '%s\n' "$files" | xargs grep -lE 'EAA[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|[a-z0-9]{20}\.supabase\.co' 2>/dev/null)
  if [ -n "$hits" ]; then bad=1; ev "patrón de clave o proyecto real en: $hits"; fi
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if printf '%s\n' "$files" | xargs grep -qF -e "$val" 2>/dev/null; then bad=1; ev "un valor de .env aparece en archivos versionados"; fi
    done <<< "$vals"
  fi
  if [ "$bad" = 0 ]; then ok S005-C7; ev "ningún archivo versionado contiene patrones de clave ni valores de .env"; else ko S005-C7; fi
}

s005_c1
s002_test S005-C2 src/repo/memory.test.ts 1 'upsert dos veces'
s002_test S005-C3 src/repo/memory.test.ts 1 'nunca lee filas'
s002_test S005-C4 src/repo/supabase.test.ts 4
s002_test S005-C5 src/sync.test.ts 3
s005_c6
s005_c7

# ---- Spec 006 · informe semanal con IA ----

s006_c1() {
  local out
  if out=$($NODE --test src/llm/*.test.ts src/report/*.test.ts 2>&1); then ok S006-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S006-C1; ev "$out"; fi
}

s006_c2() {
  local n
  n=$(find evals/cases/weekly -name '*.json' | wc -l | tr -d ' ')
  if [ "$n" != 6 ]; then ko S006-C2; ev "hay $n casos en evals/cases/weekly, se esperan 6"; return; fi
  s002_test S006-C2 src/report/facts.test.ts 7 'caso |casos sintéticos'
}

# Además de los tests del cliente: ningún nombre de modelo escrito en el código (llega por LLM_MODEL).
s006_c6() {
  local hits
  hits=$(grep -rnE '"claude-[a-z0-9]|claude-(opus|sonnet|haiku|fable)' src scripts 2>/dev/null)
  if [ -n "$hits" ]; then ko S006-C6; ev "nombre de modelo en el código: $hits"; return; fi
  s002_test S006-C6 src/llm/claude.test.ts 5
}

s006_c8() {
  local files hits vals val bad=0 f
  files=$(git ls-files --cached --others --exclude-standard | grep -vE '^\.env$')
  hits=$(printf '%s\n' "$files" | xargs grep -lE 'sk-ant-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}' 2>/dev/null)
  if [ -n "$hits" ]; then bad=1; ev "patrón de clave en: $hits"; fi
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if printf '%s\n' "$files" | xargs grep -qF -e "$val" 2>/dev/null; then bad=1; ev "un valor de .env aparece en un archivo versionado"; fi
    done <<< "$vals"
  fi
  grep -qE '^(ANTHROPIC_API_KEY|LLM_MODEL)=$' .env.example || { bad=1; ev ".env.example no trae ANTHROPIC_API_KEY/LLM_MODEL vacías"; }
  [ "$(grep -cE '^(ANTHROPIC_API_KEY|LLM_MODEL)=$' .env.example)" = 2 ] || { bad=1; ev ".env.example debe traer las 2 variables del LLM vacías"; }
  for f in evals/cases/weekly/*.json; do
    grep -qE '"synthetic": true' "$f" || { bad=1; ev "$f no se declara sintético"; }
  done
  if [ "$bad" = 0 ]; then ok S006-C8; ev "sin claves ni valores de .env en archivos versionados; casos declarados sintéticos"; else ko S006-C8; fi
}

s006_c1
s006_c2
s002_test S006-C3 src/report/verify.test.ts 4 '^verify (acepta|rechaza)'
s002_test S006-C4 src/report/weekly.test.ts 2 '^weekly con IA (que inventa un número dos veces|correcta)'
s002_test S006-C5 src/report/weekly.test.ts 1 '^prompt:'
s006_c6
s002_test S006-C7 src/report/template.test.ts 6 '^plantilla '
s006_c8

# ---- Spec 007 · conexión de Meta por botón y renovación del token ----

s007_c1() {
  local out
  if out=$($NODE --test workers/meta/ 2>&1); then ok S007-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S007-C1; ev "$out"; fi
}

s007_c8() {
  local good=1 f=workers/meta/wrangler.toml
  [ -f "$f" ] || { ko S007-C8; ev "falta $f"; return; }
  # Sin valores: ningún nombre de secreto tiene asignación ni hay valores con forma de token o clave.
  grep -iE '^[[:space:]]*[A-Za-z_]*(SECRET|TOKEN|KEY|PASSWORD)[A-Za-z_]*[[:space:]]*=' "$f" && good=0
  grep -E 'EAA[A-Za-z0-9]{20,}' "$f" && good=0
  grep -E '=[[:space:]]*"[A-Za-z0-9+/=_-]{24,}"' "$f" && good=0
  if [ "$good" = 1 ]; then ok S007-C8; ev "$f existe y sin secretos"; else ko S007-C8; fi
}

s007_c1
s002_test S007-C2 workers/meta/src/meta.test.ts 1 '^C2 '
s002_test S007-C3 workers/meta/src/meta.test.ts 1 '^C3 '
s002_test S007-C4 workers/meta/src/meta.test.ts 1 '^C4 '
s002_test S007-C5 workers/meta/src/meta.test.ts 1 '^C5 '
s002_test S007-C6 workers/meta/src/meta.test.ts 2 '^C6 '
s002_test S007-C7 workers/meta/src/meta.test.ts 1 '^C7 '
s007_c8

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
  # Solo se permiten name, main y compatibility_date como asignaciones, y desde la spec 012 las rutas
  # ([[routes]], pattern, zone_name); lo demás son comentarios.
  if grep -vE '^[[:space:]]*(#|$)' "$f" | grep -vE '^[[:space:]]*(name|main|compatibility_date|pattern|zone_name)[[:space:]]*=|^\[\[routes\]\]$' | grep -q .; then ko S004-C9; ev "wrangler.toml tiene líneas con valores inesperadas"; return; fi
  if grep -qE 'EAA[A-Za-z0-9]{20,}|(SECRET|KEY|TOKEN)[A-Z_]*[[:space:]]*=[[:space:]]*"[^"]+"' "$f"; then ko S004-C9; ev "valor de secreto en wrangler.toml"; return; fi
  ok S004-C9; ev "wrangler.toml existe y solo nombra variables en comentarios"
}

s004_c1
for n in 2 3 4 5 6 7 8; do s004_test "S004-C$n" "C$n"; done
s004_c9

# ---- Spec 003 · panel web de la marca ----

s003_web() {
  # Deja web/node_modules listo (una vez); sin red falla con un mensaje claro.
  if [ ! -d web/node_modules ]; then (cd web && npm ci --no-audit --no-fund >/dev/null 2>&1) || return 1; fi
}

s003_npm() {
  local id="$1" script="$2" out
  s003_web || { ko "$id"; ev "no se pudo instalar web/node_modules"; return; }
  if out=$(cd web && npm run "$script" 2>&1); then ok "$id"; ev "npm run $script: exit 0"; else ko "$id"; ev "$out"; fi
}

s003_c3() {
  local out
  s003_web || { ko S003-C3; ev "no se pudo instalar web/node_modules"; return; }
  if out=$(cd web && npm test 2>&1); then ok S003-C3; ev "$(printf '%s\n' "$out" | grep -E '^ +(Test Files|Tests) ' | tr -s ' ' | tr '\n' ' ')"; else ko S003-C3; ev "$out"; fi
}

s003_c4() {
  local out
  if out=$(python3 - <<'PY'
import re, sys
doc = open("docs/design-system.md", encoding="utf-8").read()
block = re.search(r"```css\n(.*?)```", doc, re.S).group(1)
block = re.sub(r"/\*.*?\*/", "", block, flags=re.S)
pairs = re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", block)
css = open("web/src/styles/tokens.css", encoding="utf-8").read()
css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
have = {k: re.sub(r"\s+", " ", v.strip()) for k, v in re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", css)}
missing = [f"{k}: {v}" for k, v in pairs if have.get(k) != re.sub(r"\s+", " ", v.strip())]
print(f"{len(pairs)} tokens del documento")
if missing:
    print("faltan o difieren:", *missing, sep="\n  ")
    sys.exit(1)
PY
  ); then ok S003-C4; ev "$out; todos presentes en web/src/styles/tokens.css con su valor"; else ko S003-C4; ev "$out"; fi
}

s003_c5() {
  local out
  if out=$(python3 - <<'PY'
import re, sys, pathlib
doc = open("docs/design-system.md", encoding="utf-8").read()
allowed = {h.lower() for h in re.findall(r"#([0-9A-Fa-f]{6})\b", re.search(r"```css\n(.*?)```", doc, re.S).group(1))}
bad = []
n = 0
for f in pathlib.Path("web/src").rglob("*"):
    if f.is_file() and f.suffix in {".ts", ".tsx", ".css", ".html"}:
        n += 1
        for m in re.finditer(r"#([0-9A-Fa-f]{3,8})\b", f.read_text(encoding="utf-8")):
            if m.group(1).lower() not in allowed:
                bad.append(f"{f}: #{m.group(1)}")
print(f"{n} archivos revisados, {len(allowed)} colores permitidos")
if bad:
    print(*bad, sep="\n")
    sys.exit(1)
PY
  ); then ok S003-C5; ev "$out; ningún hexadecimal fuera de los tokens"; else ko S003-C5; ev "$out"; fi
}

s003_c6() {
  local out s good=1
  for s in Resumen Alertas Historial; do [ -f "web/src/screens/$s.tsx" ] || { good=0; ev "falta web/src/screens/$s.tsx"; }; done
  s003_web || { ko S003-C6; ev "no se pudo instalar web/node_modules"; return; }
  if [ "$good" = 1 ] && out=$(cd web && npx vitest run src/screens/screens.test.tsx 2>&1); then
    ok S003-C6; ev "3 pantallas x (cargando, vacío, error, datos): $(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"
  else ko S003-C6; ev "${out:-}"; fi
}

s003_c7() {
  local bad=0 vals val
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if grep -rqF -e "$val" web/src web/index.html web/public 2>/dev/null; then bad=1; ev "un valor de .env aparece en web/"; fi
    done <<< "$vals"
  fi
  grep -q 'fixtureData: DashboardData' web/src/data/fixture.ts || { bad=1; ev "el fixture no está tipado como DashboardData"; }
  if grep -rEl 'EAA[A-Za-z0-9]{20,}' web/src >/dev/null 2>&1; then bad=1; ev "patrón de token EAA en web/src"; fi
  s003_web || bad=1
  (cd web && npx vitest run src/data/fixture.test.ts >/dev/null 2>&1) || { bad=1; ev "falla web/src/data/fixture.test.ts"; }
  if [ "$bad" = 0 ]; then ok S003-C7; ev "fixture tipado DashboardData (typecheck, C2) + test del fixture; sin valores de .env ni tokens"; else ko S003-C7; fi
}

s003_c8() {
  local f w bad=0 res=""
  for r in resumen alertas historial; do
    for w in 1280 375; do
      f="docs/screens/$r-$w.png"
      if [ ! -s "$f" ]; then bad=1; ev "falta $f"; continue; fi
      if ! file "$f" | grep -q "PNG image data, $w x "; then bad=1; ev "$f no mide $w px de ancho"; fi
      res="$res $r-$w"
    done
  done
  if [ "$bad" = 0 ]; then ok S003-C8; ev "6 capturas PNG con el ancho correcto:$res"; else ko S003-C8; fi
}

s003_npm S003-C1 build
s003_npm S003-C2 typecheck
s003_c3
s003_c4
s003_c5
s003_c6
s003_c7
s003_c8

# ---- Spec 008 · panel v2: módulos, agentes y bandeja ----

s008_c1() {
  local out bad=0 s
  s003_web || { ko S008-C1; ev "no se pudo instalar web/node_modules"; return; }
  for s in build typecheck test; do
    if ! out=$(cd web && npm run "$s" 2>&1); then bad=1; ev "npm run $s falló: $out"; fi
  done
  if [ "$bad" = 0 ]; then ok S008-C1; ev "build, typecheck y test: exit 0; $(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"; else ko S008-C1; fi
}

# Corre un archivo de test de web/ y exige que pase.
s008_vitest() {
  local id="$1" file="$2" what="$3" out
  s003_web || { ko "$id"; ev "no se pudo instalar web/node_modules"; return; }
  if [ -f "web/$file" ] && out=$(cd web && npx vitest run "$file" 2>&1); then
    ok "$id"; ev "$what — $file:$(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"
  else ko "$id"; ev "${out:-falta web/$file}"; fi
}

s008_c5() {
  local hits
  # Spec 010: el proveedor del API habla con la red. Spec 011: también el cliente del ingreso por email.
  hits=$(grep -rnE '\bfetch\(|XMLHttpRequest|new WebSocket|sendBeacon|EventSource' web/src --include='*.ts' --include='*.tsx' | grep -vE '\.test\.tsx?:|^web/src/data/apiProvider\.ts:|^web/src/auth/client\.ts:' || true)
  if [ -n "$hits" ]; then ko S008-C5; ev "llamadas de red en web/src fuera de apiProvider.ts y auth/client.ts: $hits"; return; fi
  s008_vitest S008-C5 src/screens/bandeja.test.tsx "aprobar/rechazar se reflejan en la cola de Prioridad, fetch/XHR espiados sin llamadas; web/src sin APIs de red fuera de apiProvider.ts y auth/client.ts"
}

s008_c8() {
  local r w f bad=0
  for r in prioridad informes modulo-paid-growth modulo-store-conversion modulo-no-disponible agentes agente agente-creativo bandeja; do
    for w in 1280 375; do
      f="docs/screens/$r-$w.png"
      if [ ! -s "$f" ]; then bad=1; ev "falta $f"; continue; fi
      file "$f" | grep -q "PNG image data, $w x " || { bad=1; ev "$f no mide $w px de ancho"; }
    done
  done
  if ! out=$(python3 - <<'PY'
import json, sys
d = json.load(open("docs/screens/overflow.json", encoding="utf-8"))
need = ["prioridad", "informes", "modulo-paid-growth", "modulo-store-conversion", "modulo-no-disponible", "agentes", "agente", "agente-creativo", "bandeja"]
bad = [f"{k}: {v['scrollWidth']}px" for k, v in d.items() if v["scrollWidth"] > v["viewport"]]
missing = [n for n in need if f"{n}-375" not in d]
if bad or missing:
    print("desborde:", bad, "sin medir a 375:", missing); sys.exit(1)
print(f"{len(d)} mediciones, ninguna más ancha que su ventana")
PY
  ); then bad=1; fi
  if [ "$bad" = 0 ]; then ok S008-C8; ev "18 capturas nuevas (9 pantallas x 1280/375) con el ancho correcto"; else ko S008-C8; fi
  ev "${out:-}"
}

s008_c1
s008_vitest S008-C2 src/screens/modulos.test.tsx "8 módulos en el menú, 6 Próximamente con pantalla no disponible y sin números"
s008_vitest S008-C3 src/screens/agentes.test.tsx "7 agentes con vista propia, Creativo 'Después del curso'"
s008_vitest S008-C4 src/data/evidence.test.tsx "toda recomendación con evidencia, en el fixture y en el render"
s008_c5
s008_vitest S008-C6 src/data/period.test.tsx "semana, mes y período elegido dan datos y pantallas distintas"
# C7: ningún hexadecimal fuera de los tokens (mismo chequeo que S003-C5) y los criterios de 003 en verde.
s008_c7() {
  local out
  out=$( (s003_c5) 2>&1 )   # subshell: no suma a los contadores de la suite
  if printf '%s\n' "$out" | grep -q '^PASS S003-C5'; then
    ok S008-C7; ev "$(printf '%s\n' "$out" | sed -n 's/^ *| //p'); los S003-* corren en esta misma suite"
  else ko S008-C7; ev "$out"; fi
}
s008_c7
s008_c8

# ---- Spec 009 · proceso diario automático ----

s009_c1() {
  local out
  if out=$($NODE --test workers/daily/ 2>&1); then ok S009-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S009-C1; ev "$out"; fi
}

s009_c8() {
  local sql=db/migrations/0002_credentials_and_sent.sql t good=1
  [ -f "$sql" ] || { ko S009-C8; ev "falta $sql"; return; }
  for t in brand_credentials sent_alerts; do
    grep -qiE "^create table $t \(" "$sql" || { good=0; ev "falta la tabla $t"; }
    grep -qiE "^alter table $t enable row level security;" "$sql" || { good=0; ev "falta RLS en $t"; }
    awk -v t="$t" 'tolower($0) ~ "^create table "t" " {f=1} f && /^  brand_id uuid not null references brands/ {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta brand_id en $t"; }
  done
  [ "$(grep -ciE '^create policy [a-z_]+ on sent_alerts$' "$sql")" = 1 ] || { good=0; ev "sent_alerts debe tener una política por marca"; }
  if grep -iE 'policy' "$sql" | grep -vE '^[[:space:]]*--' | grep -qi 'brand_credentials'; then good=0; ev "brand_credentials no debe tener políticas"; fi
  grep -qiE '^alter table brands add column active boolean' "$sql" || { good=0; ev "falta brands.active"; }
  grep -qiE '^alter table brands add column notify jsonb' "$sql" || { good=0; ev "falta brands.notify"; }
  if [ "$good" = 1 ]; then ok S009-C8; ev "brand_credentials y sent_alerts con brand_id y RLS; sin política en brand_credentials; brands.active y brands.notify"; else ko S009-C8; fi
}

s009_c9() {
  local good=1 f=workers/daily/wrangler.toml
  [ -f "$f" ] || { ko S009-C9; ev "falta $f"; return; }
  # Spec 013 suma el cron semanal al mismo arreglo: se exige que el diario siga declarado.
  grep -qE '^crons[[:space:]]*=[[:space:]]*\[(.*, *)?"0 11 \* \* \*"(, *.*)?\]' "$f" || { good=0; ev "no declara el cron de las 11:00 UTC"; }
  grep -qE '^\[triggers\]' "$f" || { good=0; ev "falta [triggers]"; }
  grep -iE '^[[:space:]]*[A-Za-z_]*(SECRET|TOKEN|KEY|PASSWORD)[A-Za-z_]*[[:space:]]*=' "$f" && { good=0; ev "asigna un secreto"; }
  grep -E 'EAA[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}|sb_secret_|=[[:space:]]*"[A-Za-z0-9+/=_-]{24,}"' "$f" && { good=0; ev "valor con forma de secreto"; }
  grep -E '=[[:space:]]*"[^"]+"' "$f" | grep -vE '^(name|main|compatibility_date)[[:space:]]*=' | grep -q . && { good=0; ev "una variable trae valor"; }
  if [ "$good" = 1 ]; then ok S009-C9; ev "$f declara el cron \"0 11 * * *\" y ninguna variable trae valor"; else ko S009-C9; fi
}

s009_c1
s002_test S009-C2 workers/daily/src/daily.test.ts 2 '^C2 '
s002_test S009-C3 workers/daily/src/daily.test.ts 2 '^C3 '
s002_test S009-C4 workers/daily/src/daily.test.ts 1 '^C4 '
s002_test S009-C5 workers/daily/src/daily.test.ts 1 '^C5 '
s002_test S009-C6 workers/daily/src/daily.test.ts 1 '^C6 '
s002_test S009-C7 workers/daily/src/daily.test.ts 1 '^C7 '
s009_c8
s009_c9

# ---- Spec 010 · API de la marca y panel con datos reales ----

S010_TEST=workers/api/src/api.test.ts

s010_c1() {
  local out bad=0 s
  if ! out=$($NODE --test workers/api/ 2>&1); then bad=1; ev "workers/api: $out"; else ev "workers/api: $(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; fi
  s003_web || { ko S010-C1; ev "no se pudo instalar web/node_modules"; return; }
  for s in build typecheck test; do
    if ! out=$(cd web && npm run "$s" 2>&1); then bad=1; ev "npm run $s falló: $out"; fi
  done
  if [ "$bad" = 0 ]; then ok S010-C1; ev "web/: build, typecheck y test exit 0; $(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"; else ko S010-C1; fi
}

# C2: los tests de authenticate y, además, la migración guarda solo el hash, con RLS y sin políticas.
s010_c2() {
  local sql=db/migrations/0003_brand_access.sql good=1 body out c
  [ -f "$sql" ] || { ko S010-C2; ev "falta $sql"; return; }
  body=$(awk 'tolower($0) ~ /^create table brand_access / {f=1; next} f && /^\);/ {exit} f {print}' "$sql")
  for c in brand_id token_hash created_at revoked_at; do
    printf '%s\n' "$body" | grep -qE "^[[:space:]]+$c[[:space:]]" || { good=0; ev "falta la columna $c"; }
  done
  if printf '%s\n' "$body" | grep -vE '^[[:space:]]+(brand_id|token_hash|created_at|revoked_at)[[:space:]]' | grep -q .; then
    good=0; ev "brand_access tiene columnas de más (¿el token en claro?)"
  fi
  grep -qiE '^alter table brand_access enable row level security;' "$sql" || { good=0; ev "falta RLS en brand_access"; }
  if grep -qiE 'create policy [a-z_]+ on brand_access' "$sql"; then good=0; ev "brand_access no debe tener políticas"; fi
  out=$( (s002_test S010-C2 "$S010_TEST" 3 '^C2 ') 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S010-C2' || { good=0; ev "$out"; }
  if [ "$good" = 1 ]; then ok S010-C2; ev "3 tests de authenticate y hash; 0003 con solo el hash, RLS y sin políticas"; else ko S010-C2; fi
}

s010_c5() {
  local out good=1
  out=$( (s002_test S010-C5 "$S010_TEST" 1 '^C5 ') 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S010-C5' || { good=0; ev "$out"; }
  out=$( (s008_vitest S010-C5 src/screens/ejemplo.test.tsx "render") 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S010-C5' || { good=0; ev "$out"; }
  if [ "$good" = 1 ]; then ok S010-C5; ev "el Worker marca source example lo no real; render: 7 pantallas rotuladas, Resumen/Alertas/Historial sin rótulo"; else ko S010-C5; fi
}

# C7: el bundle, sin API y con VITE_API_URL, no contiene la clave de servicio ni valores con forma de
# clave, aunque la variable esté en el entorno del build.
s010_c7() {
  local tmp out bad=0 canary="canary-service-key-no-debe-aparecer-010" d hits
  s003_web || { ko S010-C7; ev "no se pudo instalar web/node_modules"; return; }
  tmp=$(mktemp -d)
  if ! out=$(cd web && SUPABASE_SERVICE_KEY="$canary" npx vite build --outDir "$tmp/fixture" --emptyOutDir 2>&1); then bad=1; ev "$out"; fi
  if ! out=$(cd web && SUPABASE_SERVICE_KEY="$canary" VITE_API_URL="https://api.ejemplo.test" npx vite build --outDir "$tmp/api" --emptyOutDir 2>&1); then bad=1; ev "$out"; fi
  for d in "$tmp/fixture" "$tmp/api" web/dist; do
    [ -d "$d" ] || { bad=1; ev "no existe $d"; continue; }
    hits=$(grep -rlE "SUPABASE_SERVICE_KEY|service_role|$canary|eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}|[a-z0-9]{20}\.supabase\.co" "$d" 2>/dev/null)
    if [ -n "$hits" ]; then bad=1; ev "patrón de clave en: $hits"; fi
  done
  grep -rqF "api.ejemplo.test" "$tmp/api" || { bad=1; ev "el build con VITE_API_URL no la incluye (¿no se armó en modo API?)"; }
  rm -rf "$tmp"
  if [ "$bad" = 0 ]; then ok S010-C7; ev "web/dist y builds con y sin VITE_API_URL sin SUPABASE_SERVICE_KEY, canario ni valores con forma de clave"; else ko S010-C7; fi
}

s010_c1
s010_c2
s002_test S010-C3 "$S010_TEST" 1 '^C3 '
s002_test S010-C4 "$S010_TEST" 2 '^C4 '
s010_c5
s002_test S010-C6 "$S010_TEST" 1 '^C6 '
s010_c7
s008_vitest S010-C8 src/data/apiProvider.test.tsx "apiProvider con fetch falso: datos válidos, 401 a la pantalla de acceso, falla de red con reintento, fixture sin VITE_API_URL"
s002_test S010-C9 "$S010_TEST" 1 '^C9 '

# ---- Spec 011 · login por enlace al email (Supabase Auth) ----

S011_TEST=workers/api/src/login.test.ts

s011_c1() {
  local out bad=0 s f
  for f in "$S011_TEST" web/src/auth/ingreso.test.tsx; do [ -f "$f" ] || { bad=1; ev "falta $f"; }; done
  if ! out=$($NODE --test workers/api/ 2>&1); then bad=1; ev "workers/api: $out"; else ev "workers/api: $(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; fi
  s003_web || { ko S011-C1; ev "no se pudo instalar web/node_modules"; return; }
  for s in build typecheck test; do
    if ! out=$(cd web && npm run "$s" 2>&1); then bad=1; ev "npm run $s falló: $out"; fi
  done
  if [ "$bad" = 0 ]; then ok S011-C1; ev "web/: build, typecheck y test exit 0; $(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"; else ko S011-C1; fi
}

# C5: brand_members e invites con RLS y exactamente una política cada una.
s011_c5() {
  local sql=db/migrations/0004_brand_members.sql good=1 t n
  [ -f "$sql" ] || { ko S011-C5; ev "falta $sql"; return; }
  for t in brand_members invites; do
    grep -qiE "^create table $t \(" "$sql" || { good=0; ev "falta la tabla $t"; }
    grep -qiE "^alter table $t enable row level security;" "$sql" || { good=0; ev "falta RLS en $t"; }
    n=$(grep -ciE "^create policy [a-z_]+ on $t\$" "$sql")
    [ "$n" = 1 ] || { good=0; ev "$t tiene $n políticas, se esperaba 1"; }
  done
  for c in user_id brand_id role; do
    awk 'tolower($0) ~ /^create table brand_members / {f=1; next} f && /^\);/ {exit} f {print}' "$sql" | grep -qE "^[[:space:]]+$c[[:space:]]" || { good=0; ev "brand_members sin $c"; }
  done
  for c in email brand_id role created_at used_at; do
    awk 'tolower($0) ~ /^create table invites / {f=1; next} f && /^\);/ {exit} f {print}' "$sql" | grep -qE "^[[:space:]]+$c[[:space:]]" || { good=0; ev "invites sin $c"; }
  done
  grep -qE 'using \(user_id = \(select auth\.uid\(\)\)\)' "$sql" || { good=0; ev "la política de brand_members no limita a las filas propias"; }
  if [ "$good" = 1 ]; then ok S011-C5; ev "brand_members (user_id, brand_id, role) e invites (email, brand_id, role, created_at, used_at): RLS y una política cada una"; else ko S011-C5; fi
}

# C6: el bundle no lleva la clave de servicio ni el secreto JWT, aunque estén en el entorno del build;
# tampoco los valores de esas variables si existe .env (sin imprimirlos), ni una VITE_ con nombre de secreto.
s011_c6() {
  local tmp out bad=0 d hits vals val n=0 envf
  local c_service="canary-service-key-no-debe-aparecer-011" c_jwt="canary-jwt-secret-no-debe-aparecer-011" c_secret="canary-secret-key-no-debe-aparecer-011"
  s003_web || { ko S011-C6; ev "no se pudo instalar web/node_modules"; return; }
  tmp=$(mktemp -d)
  if ! out=$(cd web && SUPABASE_SERVICE_KEY="$c_service" SUPABASE_JWT_SECRET="$c_jwt" SUPABASE_SECRET_KEY="$c_secret" VITE_API_URL="https://api.ejemplo.test" npx vite build --outDir "$tmp/api" --emptyOutDir 2>&1); then bad=1; ev "$out"; fi
  for d in "$tmp/api" web/dist; do
    [ -d "$d" ] || { bad=1; ev "no existe $d"; continue; }
    hits=$(grep -rlE "SUPABASE_SERVICE_KEY|SUPABASE_JWT_SECRET|SUPABASE_SECRET_KEY|service_role|$c_service|$c_jwt|$c_secret|sb_secret_[A-Za-z0-9]+|eyJ[A-Za-z0-9_-]{20,}" "$d" 2>/dev/null)
    if [ -n "$hits" ]; then bad=1; ev "patrón de clave o secreto en: $hits"; fi
  done
  grep -rqF "api.ejemplo.test" "$tmp/api" || { bad=1; ev "el build con VITE_API_URL no la incluye"; }
  if [ -f .env ]; then
    vals=$(grep -E '^[A-Za-z_]*(SERVICE|SECRET|JWT)[A-Za-z_]*=' .env | sed 's/^[A-Za-z_]*=//' | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      n=$((n + 1))
      if grep -rqF -e "$val" "$tmp/api" web/dist 2>/dev/null; then bad=1; ev "un valor secreto de .env aparece en el bundle"; fi
    done <<< "$vals"
  fi
  for envf in .env web/.env web/.env.local web/.env.production; do
    [ -f "$envf" ] || continue
    if grep -qE '^VITE_[A-Za-z_]*(SERVICE|SECRET|JWT)' "$envf"; then bad=1; ev "$envf define una VITE_ con nombre de secreto: Vite la metería en el bundle"; fi
  done
  rm -rf "$tmp"
  if [ "$bad" = 0 ]; then ok S011-C6; ev "build con canarios de SUPABASE_SERVICE_KEY, SUPABASE_JWT_SECRET y SUPABASE_SECRET_KEY y web/dist: sin nombres, canarios ni patrones de clave; valores secretos de .env revisados: $n"; else ko S011-C6; fi
}

# C8: el token por marca sigue autenticando con el ingreso configurado, y la suite de 010 sigue verde.
s011_c8() {
  local out good=1
  out=$( (s002_test S011-C8 "$S011_TEST" 1 '^C8 ') 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S011-C8' || { good=0; ev "$out"; }
  out=$($NODE --test "$S010_TEST" 2>&1) || { good=0; ev "$S010_TEST: $out"; }
  if [ "$good" = 1 ]; then ok S011-C8; ev "token por marca con login configurado: 200 con su marca, /api/me con su marca, token desconocido 401; $S010_TEST completo en verde"; else ko S011-C8; fi
}

s011_c1
s002_test S011-C2 "$S011_TEST" 5 '^C2 '
s002_test S011-C3 "$S011_TEST" 1 '^C3 '
s002_test S011-C4 "$S011_TEST" 1 '^C4 '
s011_c5
s011_c6
s008_vitest S011-C7 src/auth/ingreso.test.tsx "render del ingreso: inicial, enviado, error, enlace vencido, selector; sesión vencida por 7 días vuelve al ingreso"
s011_c8

# ---- Spec 015 · endurecimiento de conectores ----

s015_c1() {
  local out
  if out=$($NODE --test 'src/**/*.test.ts' 'workers/**/*.test.ts' 2>&1); then ok S015-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S015-C1; ev "$out"; fi
}

s015_c4() {
  local hits
  hits=$(grep -rnE 'AES-GCM|subtle\.(encrypt|decrypt)' --include='*.ts' --include='*.js' --include='*.tsx' src workers scripts web 2>/dev/null | grep -v '^src/crypto/' | grep -v '/node_modules/')
  if [ -z "$hits" ] && [ -f src/crypto/credentials.ts ]; then ok S015-C4; ev "AES-GCM solo en src/crypto/credentials.ts"; else ko S015-C4; ev "${hits:-falta src/crypto/credentials.ts}"; fi
}

s015_c6() {
  local bad=0 hits val vals
  hits=$(git ls-files | grep -v '^evals/run.sh$' | xargs grep -lE 'EAA[A-Za-z0-9]{20,}' 2>/dev/null)
  if [ -n "$hits" ]; then bad=1; ev "patrón EAA en: $hits"; fi
  if git ls-files --error-unmatch .env >/dev/null 2>&1; then bad=1; ev ".env está versionado"; fi
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if git ls-files -z | xargs -0 grep -qF -e "$val" 2>/dev/null; then bad=1; ev "un valor de .env aparece en archivos versionados"; fi
    done <<< "$vals"
  fi
  if [ "$bad" = 0 ]; then ok S015-C6; ev "ningún archivo versionado trae el patrón EAA ni valores de .env"; else ko S015-C6; fi
}

s015_c1
s002_test S015-C2 src/connectors/http.test.ts 1 '^C2 '
s002_test S015-C3 src/crypto/credentials.test.ts 1 '^C3 '
s015_c4
s002_test S015-C5 src/connectors/tiendanube.test.ts 1 '^C5 '
s015_c6

# ---- Spec 013 · informe semanal programado ----

s013_c1() {
  local out
  if out=$($NODE --test workers/daily/src/weekly.test.ts src/repo/reports.test.ts 2>&1); then ok S013-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S013-C1; ev "$out"; fi
}

s013_c7() {
  local good=1 f=workers/daily/wrangler.toml
  grep -qE '^crons[[:space:]]*=[[:space:]]*\["0 11 \* \* \*", "0 11 \* \* MON"\]' "$f" || { good=0; ev "$f no declara el cron diario y el semanal (lunes 11:00 UTC)"; }
  grep -qF 'export const WEEKLY_CRON = "0 11 * * MON";' workers/daily/src/index.ts || { good=0; ev "WEEKLY_CRON no coincide con wrangler.toml"; }
  if [ "$good" = 1 ]; then s002_test S013-C7 workers/daily/src/weekly.test.ts 1 '^W7 '; else ko S013-C7; fi
}

s013_c8() {
  local sql=db/migrations/0005_reports.sql good=1 c
  [ -f "$sql" ] || { ko S013-C8; ev "falta $sql"; return; }
  grep -qiE '^create table reports \(' "$sql" || { good=0; ev "falta la tabla reports"; }
  awk 'tolower($0) ~ /^create table reports / {f=1} f && /^  brand_id uuid not null references brands/ {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta brand_id en reports"; }
  for c in week_start body source facts created_at sent_at; do
    awk -v c="$c" 'tolower($0) ~ /^create table reports / {f=1} f && $1 == c {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta la columna $c"; }
  done
  grep -qiE 'primary key \(brand_id, week_start\)' "$sql" || { good=0; ev "falta la clave (brand_id, week_start)"; }
  grep -qiE "^alter table reports enable row level security;" "$sql" || { good=0; ev "falta RLS en reports"; }
  [ "$(grep -ciE '^create policy [a-z_]+ on reports$' "$sql")" = 1 ] || { good=0; ev "reports debe tener una política por marca"; }
  if [ "$good" = 1 ]; then ok S013-C8; ev "reports con brand_id, clave (brand_id, week_start), RLS y una política"; else ko S013-C8; fi
}

s013_c1
s002_test S013-C2 workers/daily/src/weekly.test.ts 1 '^W2 '
s002_test S013-C3 workers/daily/src/weekly.test.ts 2 '^W3 '
s002_test S013-C4 workers/daily/src/weekly.test.ts 1 '^W4 '
s002_test S013-C5 workers/daily/src/weekly.test.ts 1 '^W5 '
s002_test S013-C6 workers/daily/src/weekly.test.ts 1 '^W6 '
s013_c7
s013_c8
s002_test S013-C9 workers/daily/src/weekly.test.ts 1 '^W9 '

# ---- Spec 012 · despliegue en Cloudflare (todo estático: sin credenciales ni llamadas a Cloudflare) ----

S012_WORKERS="api daily tiendanube meta"

# C1: cada Worker con nombre, main, compatibility_date y sin valores en nombres *SECRET*|*TOKEN*|*KEY*.
s012_c1() {
  local w f bad=0 k
  for w in $S012_WORKERS; do
    f=workers/$w/wrangler.toml
    [ -f "$f" ] || { bad=1; ev "falta $f"; continue; }
    for k in name main compatibility_date; do
      grep -qE "^$k = \"[^\"]+\"" "$f" || { bad=1; ev "$f: falta $k"; }
    done
  done
  for f in workers/*/wrangler.toml web/wrangler.toml; do
    if grep -vE '^[[:space:]]*#' "$f" | grep -iE '(SECRET|TOKEN|KEY)[A-Z_]*[[:space:]]*=[[:space:]]*"[^"]+"' | grep -q .; then bad=1; ev "$f: asignación con valor a un nombre de secreto"; fi
    if grep -qE 'eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}|[0-9]{8,}:[A-Za-z0-9_-]{30,}' "$f"; then bad=1; ev "$f: valor con forma de clave"; fi
  done
  if [ "$bad" = 0 ]; then ok S012-C1; ev "4 wrangler.toml con name, main y compatibility_date, sin valores de secretos"; else ko S012-C1; fi
}

# C2: cron del proceso diario y directorio de assets del panel.
s012_c2() {
  local bad=0
  grep -qE '^crons = \["[^"]+"(, "[^"]+")*\]' workers/daily/wrangler.toml || { bad=1; ev "daily sin cron"; }
  grep -qE '^directory = "\./dist"' web/wrangler.toml || { bad=1; ev "web/wrangler.toml sin assets directory ./dist"; }
  grep -qE '^dist$' web/.gitignore || { bad=1; ev "dist no queda ignorado"; }
  grep -qxF '.wrangler/' .gitignore || { bad=1; ev ".wrangler/ no está en el .gitignore"; }
  if [ "$bad" = 0 ]; then ok S012-C2; ev "daily: $(grep -E '^crons' workers/daily/wrangler.toml); web: assets ./dist; .wrangler/ ignorado"; else ko S012-C2; fi
}

# C3: dry-run lista las 5 piezas sin invocar wrangler (wrangler falso en PATH que falla si se lo llama).
s012_c3() {
  local tmp out rc bad=0 p
  tmp=$(mktemp -d)
  printf '#!/bin/sh\necho WRANGLER-LLAMADO >&2\nexit 99\n' > "$tmp/wrangler"; chmod +x "$tmp/wrangler"
  out=$(PATH="$tmp:$PATH" SUPABASE_URL=https://ejemplo.test META_APP_ID=123 VITE_API_URL=https://api.ejemplo.test scripts/deploy.sh all --dry-run 2>&1); rc=$?
  rm -rf "$tmp"
  [ "$rc" = 0 ] || { bad=1; ev "rc=$rc: $out"; }
  for p in api daily tiendanube meta web; do printf '%s\n' "$out" | grep -qE "^\[$p\] wrangler deploy" || { bad=1; ev "el plan no lista $p"; }; done
  printf '%s\n' "$out" | grep -q WRANGLER-LLAMADO && { bad=1; ev "se invocó wrangler"; }
  if [ "$bad" = 0 ]; then ok S012-C3; ev "exit 0, 5 piezas en el plan, wrangler falso nunca llamado"; else ko S012-C3; fi
}

# C4: sin la variable obligatoria falla con mensaje claro y sin imprimir valores.
s012_c4() {
  local out rc bad=0
  out=$(env -u VITE_API_URL SUPABASE_URL=https://valor-secreto-canario.test META_APP_ID=canario-123 scripts/deploy.sh all --dry-run 2>&1); rc=$?
  [ "$rc" != 0 ] || { bad=1; ev "salió 0 sin VITE_API_URL"; }
  printf '%s\n' "$out" | grep -q 'falta la variable obligatoria VITE_API_URL' || { bad=1; ev "mensaje poco claro: $out"; }
  printf '%s\n' "$out" | grep -qE 'canario' && { bad=1; ev "imprimió un valor"; }
  if [ "$bad" = 0 ]; then ok S012-C4; ev "rc=$rc: $(printf '%s' "$out" | head -1)"; else ko S012-C4; fi
}

# C5: cada secreto del manual existe como nombre en el wrangler.toml o el código de su pieza, y los
# secretos que declara cada wrangler.toml están todos en el manual.
s012_c5() {
  local bad=0 n=0 w name line decl
  while IFS= read -r line; do
    w=$(printf '%s' "$line" | awk -F'|' '{gsub(/ /,"",$2); print $2}'); name=$(printf '%s' "$line" | awk -F'|' '{gsub(/ /,"",$3); print $3}')
    n=$((n + 1))
    if ! grep -qF "$name" "workers/$w/wrangler.toml" && ! grep -rqF "$name" "workers/$w/src"; then bad=1; ev "$w: $name no existe en su wrangler.toml ni en su código"; fi
  done < <(awk '/^## 3\. Secretos/ {f=1; next} /^## 4\./ {f=0} f' docs/deploy.md | grep -E '^\| (api|daily|tiendanube|meta) \| [A-Z_]+ \|')
  for w in $S012_WORKERS; do
    decl=$(grep -E '^#( +|.*: *)[A-Z][A-Z_]+' "workers/$w/wrangler.toml" | grep -oE '\b[A-Z][A-Z0-9]+(_[A-Z0-9]+)+\b' | grep -E 'SECRET|TOKEN|KEY' | grep -vE '^(SUPABASE_URL)$' | sort -u)
    for name in $decl; do grep -qE "^\| $w \| $name \|" docs/deploy.md || { bad=1; ev "$w: $name declarado en wrangler.toml y ausente del manual"; }; done
  done
  [ "$n" -ge 12 ] || { bad=1; ev "el manual lista $n secretos (esperados 12)"; }
  if [ "$bad" = 0 ]; then ok S012-C5; ev "$n secretos del manual cruzados con wrangler.toml/código"; else ko S012-C5; fi
}

# C6: la URL de la documentación de Cloudflare está en docs/research/.
s012_c6() {
  if grep -rqE 'https://developers\.cloudflare\.com/workers/static-assets/' docs/research/; then ok S012-C6; ev "$(grep -rlE 'developers\.cloudflare\.com/workers/static-assets/' docs/research/)"; else ko S012-C6; ev "falta la URL de Cloudflare en docs/research/"; fi
}

# C7: ningún archivo versionado contiene valores de .env (de existir) ni valores con forma de clave en
# los archivos de despliegue; .env no está versionado. No imprime valores.
s012_c7() {
  local bad=0 line val hits f n=0
  git ls-files --error-unmatch .env >/dev/null 2>&1 && { bad=1; ev ".env está versionado"; }
  if [ -f .env ]; then
    while IFS= read -r line; do
      val=${line#*=}; val=${val%\"}; val=${val#\"}
      [ "${#val}" -ge 8 ] || continue
      n=$((n + 1))
      hits=$(git grep -lF -e "$val" -- . ':!.env' 2>/dev/null | head -3)
      [ -z "$hits" ] || { bad=1; ev "un valor de .env aparece en: $hits"; }
    done < <(grep -E '^[A-Z_]+=' .env)
  fi
  for f in docs/deploy.md docs/deploy-checklist.md scripts/deploy.sh workers/*/wrangler.toml web/wrangler.toml; do
    grep -qE 'eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}|[0-9]{8,}:[A-Za-z0-9_-]{30,}' "$f" && { bad=1; ev "$f: valor con forma de clave"; }
  done
  if [ "$bad" = 0 ]; then ok S012-C7; ev "$n valores de .env buscados en lo versionado (0 hallazgos); .env no versionado; archivos de despliegue sin valores con forma de clave"; else ko S012-C7; fi
}

s012_c1
s012_c2
s012_c3
s012_c4
s012_c5
s012_c6
s012_c7

# ---- Spec 014 · agente Analista de Ads ----

s014_c1() {
  local out
  if out=$($NODE --test src/agents/ src/repo/recommendations.test.ts 2>&1); then ok S014-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S014-C1; ev "$out"; fi
}

s014_c2() {
  local n
  n=$(find evals/cases/ads-analyst -name '*.json' | wc -l | tr -d ' ')
  if [ "$n" != 8 ]; then ko S014-C2; ev "hay $n casos en evals/cases/ads-analyst, se esperan 8"; return; fi
  s002_test S014-C2 src/agents/ads-analyst/ads-analyst.test.ts 9 '^C2 '
}

# Ningún fetch en el código del agente (más estricto que "ningún método distinto de GET") y ningún
# método de escritura escrito en src/agents/; además el test que espía fetch en los 8 casos.
s014_c7() {
  local hits
  [ -d src/agents ] || { ko S014-C7; ev "falta src/agents/"; return; }
  hits=$(grep -rnE '\bfetch[[:space:]]*\(|XMLHttpRequest|graph\.facebook\.com' src/agents --include='*.ts' | grep -vE '\.test\.ts:' || true)
  hits="$hits$(grep -rniE "method[[:space:]]*:[[:space:]]*[\"'\`](POST|PUT|PATCH|DELETE)" src/agents --include='*.ts' || true)"
  if [ -n "$hits" ]; then ko S014-C7; ev "llamada de red o método de escritura en src/agents/: $hits"; return; fi
  s002_test S014-C7 src/agents/ads-analyst/ads-analyst.test.ts 1 '^C7 '
}

s014_c8() {
  local sql=db/migrations/0006_recommendations.sql good=1 c
  [ -f "$sql" ] || { ko S014-C8; ev "falta $sql"; return; }
  grep -qiE '^create table recommendations \(' "$sql" || { good=0; ev "falta la tabla recommendations"; }
  awk 'tolower($0) ~ "^create table recommendations " {f=1} f && /^  brand_id uuid not null references brands/ {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta brand_id en recommendations"; }
  for c in id agent rule subject title body priority status evidence window_start window_end created_at; do
    awk -v c="$c" 'tolower($0) ~ "^create table recommendations " {f=1} f && $1 == c {found=1} f && /^\);/ {exit} END {exit !found}' "$sql" || { good=0; ev "falta la columna $c"; }
  done
  grep -qE '^  evidence jsonb not null' "$sql" || { good=0; ev "evidence no es jsonb not null"; }
  grep -qiE '^  unique \(brand_id, rule, window_start, subject\)' "$sql" || { good=0; ev "falta la clave única (brand_id, rule, window_start, subject)"; }
  grep -qiE '^alter table recommendations enable row level security;' "$sql" || { good=0; ev "falta RLS"; }
  [ "$(grep -ciE '^create policy [a-z_]+ on recommendations$' "$sql")" = 1 ] || { good=0; ev "recommendations debe tener exactamente una política"; }
  grep -qE "brand_id = \(auth\.jwt\(\) ->> 'brand_id'\)::uuid" "$sql" || { good=0; ev "la política no filtra por brand_id"; }
  if [ "$good" = 1 ]; then ok S014-C8; ev "recommendations con brand_id, columnas de la spec, clave única de idempotencia, RLS y una política por marca"; else ko S014-C8; fi
}

s014_c9() {
  local files hits vals val bad=0 f
  files=$(git ls-files --cached --others --exclude-standard | grep -vE '^\.env$')
  hits=$(printf '%s\n' "$files" | xargs grep -lE 'sk-ant-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|[a-z0-9]{20}\.supabase\.co' 2>/dev/null | grep -v '^evals/run.sh$')
  if [ -n "$hits" ]; then bad=1; ev "patrón de clave o proyecto real en: $hits"; fi
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if printf '%s\n' "$files" | xargs grep -qF -e "$val" 2>/dev/null; then bad=1; ev "un valor de .env aparece en un archivo versionado"; fi
    done <<< "$vals"
  fi
  for f in evals/cases/ads-analyst/*.json; do
    grep -qE '"synthetic": true' "$f" || { bad=1; ev "$f no se declara sintético"; }
  done
  grep -qE '^(SUPABASE_URL|SUPABASE_SERVICE_KEY|BRAND_ID)=$' .env.example || { bad=1; ev ".env.example no trae las variables de --save vacías"; }
  if [ "$bad" = 0 ]; then ok S014-C9; ev "sin claves ni valores de .env en archivos versionados; los 8 casos se declaran sintéticos"; else ko S014-C9; fi
}

s014_c1
s014_c2
s002_test S014-C3 src/agents/ads-analyst/ads-analyst.test.ts 1 '^C3 '
s002_test S014-C4 src/agents/ads-analyst/ads-analyst.test.ts 2 '^C4 '
s002_test S014-C5 src/agents/ads-analyst/ads-analyst.test.ts 1 '^C5 '
s002_test S014-C6 src/repo/recommendations.test.ts 2 '^C6 '
s014_c7
s014_c8
s014_c9

# ---- Spec 016 · punto de entrada del Worker de Meta y token persistente ----

# C1: los tests nuevos y los existentes de workers/meta/ pasan; meta.test.ts sigue con sus 7 tests.
s016_c1() {
  local out n
  if ! out=$($NODE --test workers/meta/ 2>&1); then ko S016-C1; ev "$out"; return; fi
  n=$(printf '%s\n' "$out" | sed -n -E 's/^(ℹ|#) pass ([0-9]+)$/\2/p')
  [ "${n:-0}" -ge 12 ] || { ko S016-C1; ev "pasan ${n:-0} tests en workers/meta/, se esperan al menos 12"; return; }
  s002_test S016-C1 workers/meta/src/meta.test.ts 7
}

# C7: wrangler.toml sin secretos; el manual y el checklist listan lo nuevo (SUPABASE_SERVICE_KEY, SUPABASE_URL, /health).
s016_c7() {
  local bad=0 f=workers/meta/wrangler.toml
  grep -vE '^[[:space:]]*#' "$f" | grep -iE '(SECRET|TOKEN|KEY)[A-Z_]*[[:space:]]*=[[:space:]]*"[^"]+"' | grep -q . && { bad=1; ev "$f: asignación con valor a un nombre de secreto"; }
  grep -qE 'eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|EAA[A-Za-z0-9]{20,}' "$f" && { bad=1; ev "$f: valor con forma de clave"; }
  grep -qE '^#.*SUPABASE_SERVICE_KEY' "$f" || { bad=1; ev "$f no declara SUPABASE_SERVICE_KEY entre los secretos"; }
  grep -qE '^SUPABASE_URL = ""' "$f" || { bad=1; ev "$f no declara SUPABASE_URL vacía"; }
  grep -qE '^\| meta \| SUPABASE_SERVICE_KEY \|' docs/deploy.md || { bad=1; ev "el manual no lista meta · SUPABASE_SERVICE_KEY"; }
  grep -qE '^\| meta \| SUPABASE_URL \|' docs/deploy.md || { bad=1; ev "el manual no lista meta · SUPABASE_URL"; }
  grep -qF 'SUPABASE_SERVICE_KEY' workers/meta/src/index.ts || { bad=1; ev "el código de meta no usa SUPABASE_SERVICE_KEY"; }
  grep -q 'oauth/meta/health' docs/deploy-checklist.md || { bad=1; ev "el checklist no menciona /health de meta"; }
  if [ "$bad" = 0 ]; then ok S016-C7; ev "wrangler.toml de meta sin secretos; manual y checklist al día"; else ko S016-C7; fi
}

s016_c1
s002_test S016-C2 workers/meta/src/entry.test.ts 1 '^S016-C2 '
s002_test S016-C3 workers/meta/src/entry.test.ts 1 '^S016-C3 '
s002_test S016-C4 workers/meta/src/entry.test.ts 1 '^S016-C4 '
s002_test S016-C5 workers/meta/src/entry.test.ts 1 '^S016-C5 '
s002_test S016-C6 workers/meta/src/entry.test.ts 1 '^S016-C6 '
s016_c7

# Spec 018: correcciones del panel con datos reales.
s018_c1() {
  local out bad=0 s
  s003_web || { ko S018-C1; ev "no se pudo instalar web/node_modules"; return; }
  for s in build typecheck test; do
    if ! out=$(cd web && npm run "$s" 2>&1); then bad=1; ev "npm run $s falló: $out"; fi
  done
  if [ "$bad" = 0 ]; then ok S018-C1; ev "web/: build, typecheck y test exit 0; $(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"; else ko S018-C1; fi
}
s018_c4() {
  local good=1
  if git check-ignore -q web/src/data/contract.ts; then good=0; ev "web/src/data/contract.ts queda ignorado"; fi
  git check-ignore -q data/sent.json || { good=0; ev "data/sent.json no queda ignorado"; }
  [ -z "$(git ls-files --others --exclude-standard web/src/data)" ] || { good=0; ev "hay archivos sin versionar en web/src/data"; }
  # S002-C9 sigue verificando el estado ignorado (sub-shell: no suma a los contadores).
  ( s002_c9 ) 2>&1 | grep -q '^PASS S002-C9' || { good=0; ev "S002-C9 no pasa"; }
  if [ "$good" = 1 ]; then ok S018-C4; ev "contract.ts no ignorado, data/sent.json ignorado, web/src/data completo en git"; else ko S018-C4; fi
}
# C5: ningún hexadecimal fuera de los tokens y los criterios de 003, 008 y 010 corren en esta misma suite.
s018_c5() {
  local out
  out=$( (s003_c5) 2>&1 )
  if printf '%s\n' "$out" | grep -q '^PASS S003-C5'; then ok S018-C5; ev "$(printf '%s\n' "$out" | sed -n 's/^ *| //p'); los S003-*, S008-* y S010-* corren en esta misma suite"
  else ko S018-C5; ev "$out"; fi
}
s018_c1
s008_vitest S018-C2 src/data/clock.test.tsx "reloj inyectado: semana y mes de 7 y 30 días con dos fechas, fixture estable"
s008_vitest S018-C3 src/components/badge.test.tsx "sin contador ni insignia en modo API; con contador en fixture"
s018_c4
s018_c5

# ---- Spec 017 · Tiendanube: token persistente y punto de entrada del Worker ----

s017_c1() {
  local out
  if out=$(cd workers/tiendanube && $NODE --test 2>&1) && printf '%s' "$out" | grep -qE '(ℹ|#) fail 0( |$)' && printf '%s' "$out" | grep -qE '(ℹ|#) pass 13( |$)'; then
    ok S017-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"
  else ko S017-C1; ev "$out"; fi
}

s017_c8() {
  local good=1 f=workers/tiendanube/wrangler.toml n
  grep -iE '^[[:space:]]*[A-Za-z_]*(SECRET|TOKEN|KEY|PASSWORD)[A-Za-z_]*[[:space:]]*=' "$f" && good=0
  grep -E 'eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|[a-z0-9]{20}\.supabase\.co|=[[:space:]]*"[A-Za-z0-9+/=_-]{24,}"' "$f" && good=0
  for n in TN_CLIENT_ID TN_CLIENT_SECRET TOKEN_ENC_KEY SUPABASE_SERVICE_KEY; do
    grep -qE "^\| tiendanube \| $n \|" docs/deploy.md || { good=0; ev "el manual no menciona el secreto $n del Worker de tiendanube"; }
    grep -qF "$n" "$f" || { good=0; ev "wrangler.toml no nombra $n"; }
  done
  grep -qE '^\| tiendanube \| SUPABASE_URL \|' docs/deploy.md || { good=0; ev "el manual no menciona SUPABASE_URL de tiendanube"; }
  if [ "$good" = 1 ]; then ok S017-C8; ev "$f sin valores; el manual lista los 4 secretos y SUPABASE_URL de tiendanube"; else ko S017-C8; fi
}

s017_c1
s002_test S017-C2 workers/tiendanube/src/persist.test.ts 1 '^P2 '
s002_test S017-C3 workers/tiendanube/src/persist.test.ts 1 '^P3 '
s002_test S017-C4 workers/tiendanube/src/persist.test.ts 1 '^P4 '
s002_test S017-C5 workers/tiendanube/src/persist.test.ts 1 '^P5 '
s002_test S017-C6 workers/tiendanube/src/persist.test.ts 1 '^P6 '
s002_test S017-C7 workers/tiendanube/src/persist.test.ts 1 '^P7 '
s017_c8

# ---- Spec 019 · agente Analista de tienda ----

S019_TEST=src/agents/store-analyst/store-analyst.test.ts

s019_c1() {
  local out
  if out=$($NODE --test src/agents/store-analyst/ 2>&1); then ok S019-C1; ev "$(printf '%s\n' "$out" | grep -E '(ℹ|#) (tests|pass|fail) ' | tr '\n' ' ')"; else ko S019-C1; ev "$out"; fi
}

s019_c2() {
  local n
  n=$(find evals/cases/store-analyst -name '*.json' | wc -l | tr -d ' ')
  if [ "$n" != 8 ]; then ko S019-C2; ev "hay $n casos en evals/cases/store-analyst, se esperan 8"; return; fi
  s002_test S019-C2 "$S019_TEST" 9 '^C2 '
}

# Ningún fetch ni método de escritura en el código del agente; además el test que espía fetch en los 8 casos.
s019_c7() {
  local hits
  [ -d src/agents/store-analyst ] || { ko S019-C7; ev "falta src/agents/store-analyst/"; return; }
  hits=$(grep -rnE '\bfetch[[:space:]]*\(|XMLHttpRequest|api\.tiendanube\.com' src/agents/store-analyst --include='*.ts' | grep -vE '\.test\.ts:' || true)
  hits="$hits$(grep -rniE "method[[:space:]]*:[[:space:]]*[\"'\`](POST|PUT|PATCH|DELETE)" src/agents/store-analyst --include='*.ts' || true)"
  if [ -n "$hits" ]; then ko S019-C7; ev "llamada de red o método de escritura en src/agents/store-analyst/: $hits"; return; fi
  s002_test S019-C7 "$S019_TEST" 1 '^C7 '
}

# Claves con forma conocida o valores de .env en lo versionado (sin imprimirlos), casos marcados sintéticos y
# el script sin variables sale con error sin imprimir el valor que sí recibió.
s019_c8() {
  local files hits vals val bad=0 f out rc canary="canary-no-imprimir-019"
  files=$(git ls-files --cached --others --exclude-standard | grep -vE '^\.env$')
  hits=$(printf '%s\n' "$files" | xargs grep -lE 'sk-ant-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]+|sbp_[a-f0-9]{20,}|[a-z0-9]{20}\.supabase\.co' 2>/dev/null | grep -v '^evals/run.sh$')
  if [ -n "$hits" ]; then bad=1; ev "patrón de clave o proyecto real en: $hits"; fi
  if [ -f .env ]; then
    vals=$(sed -n 's/^[A-Za-z_][A-Za-z0-9_]*=//p' .env | tr -d '"'"'"'\r' | awk 'length($0) >= 6')
    while IFS= read -r val; do
      [ -z "$val" ] && continue
      if printf '%s\n' "$files" | xargs grep -qF -e "$val" 2>/dev/null; then bad=1; ev "un valor de .env aparece en un archivo versionado"; fi
    done <<< "$vals"
  fi
  for f in evals/cases/store-analyst/*.json; do
    grep -qE '"synthetic": true' "$f" || { bad=1; ev "$f no se declara sintético"; }
  done
  out=$(env -i PATH="$PATH" TN_ACCESS_TOKEN="$canary" $NODE scripts/analyze-store.ts 2>&1); rc=$?
  if [ "$rc" = 0 ] || ! printf '%s' "$out" | grep -q 'TN_STORE_ID' || printf '%s' "$out" | grep -qF "$canary"; then bad=1; ev "scripts/analyze-store.ts sin variables: exit $rc"; fi
  if [ "$bad" = 0 ]; then ok S019-C8; ev "sin claves ni valores de .env en archivos versionados; los 8 casos se declaran sintéticos; el script sin variables sale con error y no imprime valores"; else ko S019-C8; fi
}

s019_c1
s019_c2
s002_test S019-C3 "$S019_TEST" 1 '^C3 '
s002_test S019-C4 "$S019_TEST" 2 '^C4 '
s002_test S019-C5 "$S019_TEST" 1 '^C5 '
s002_test S019-C6 "$S019_TEST" 2 '^C6 '
s019_c7
s019_c8

# ---- Spec 020 · agentes conectados al panel ----

S020_DAILY=workers/daily/src/agents.test.ts
S020_API=workers/api/src/recommendations.test.ts

# C5: render con proveedor falso y, como en 008, ninguna llamada de red fuera de apiProvider.ts y auth/client.ts.
s020_c5() {
  local hits
  hits=$(grep -rnE '\bfetch\(|XMLHttpRequest|new WebSocket|sendBeacon|EventSource' web/src --include='*.ts' --include='*.tsx' | grep -vE '\.test\.tsx?:|^web/src/data/apiProvider\.ts:|^web/src/auth/client\.ts:' || true)
  if [ -n "$hits" ]; then ko S020-C5; ev "llamadas de red en web/src fuera de apiProvider.ts y auth/client.ts: $hits"; return; fi
  s008_vitest S020-C5 src/screens/recomendaciones.test.tsx "Prioridad real: principal con evidencia, cola con agente y estado, estado vacío, sin Ejemplo; botones → POST al API y la pantalla muestra lo guardado; fixture igual"
}

# C6: el contador con recomendaciones reales y, sin cambios, el de 018 en fixture.
s020_c6() {
  local out good=1
  out=$( (s008_vitest S020-C6 src/components/recs-badge.test.tsx "x") 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S020-C6' || { good=0; ev "$out"; }
  out=$( (s008_vitest S020-C6 src/components/badge.test.tsx "x") 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S020-C6' || { good=0; ev "$out"; }
  if [ "$good" = 1 ]; then ok S020-C6; ev "modo API: cuenta solo proposed reales (2 de 4), nada antes de cargar; fixture: cuenta las acciones propuestas como en 018"; else ko S020-C6; fi
}

# C7: ningún hexadecimal fuera de los tokens y los criterios de 003, 008, 010, 011 y 018 pasaron en esta corrida.
s020_c7() {
  local out good=1 spec
  out=$( (s003_c5) 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S003-C5' || { good=0; ev "$out"; }
  for spec in S003 S008 S010 S011 S018; do
    case "$failed_ids" in *" $spec-"*) good=0; ev "falló un criterio de $spec en esta corrida";; esac
    case "$passed_ids" in *" $spec-"*) ;; *) good=0; ev "no corrió ningún criterio de $spec";; esac
  done
  if [ "$good" = 1 ]; then ok S020-C7; ev "$(printf '%s\n' "$out" | sed -n 's/^ *| //p'); S003, S008, S010, S011 y S018 en verde en esta corrida"; else ko S020-C7; fi
}

s002_test S020-C1 "$S020_DAILY" 5 '^C1 '
s002_test S020-C2 "$S020_DAILY" 2 '^C2 '
s002_test S020-C3 "$S020_API" 5 '^C3 '
s002_test S020-C4 "$S020_API" 4 '^C4 '
s020_c5
s020_c6
s020_c7

# ---- Spec 021 · Paid Growth y Store Conversion reales; nada de ejemplo en modo API ----

S021_API=workers/api/src/paid-store.test.ts
S021_WEB=src/screens/datos-reales.test.tsx

# Corre los tests de web/$S021_WEB cuyo nombre contiene el patrón y exige que pasen todos y al menos uno.
s021_vitest() {
  local id="$1" pat="$2" what="$3" out
  s003_web || { ko "$id"; ev "no se pudo instalar web/node_modules"; return; }
  if [ -f "web/$S021_WEB" ] && out=$(cd web && npx vitest run "$S021_WEB" -t "$pat" 2>&1) && printf '%s\n' "$out" | grep -qE '^ +Tests +[1-9][0-9]* passed'; then
    ok "$id"; ev "$what — $S021_WEB [$pat]:$(printf '%s\n' "$out" | grep -E '^ +Tests ' | tr -s ' ')"
  else ko "$id"; ev "${out:-falta web/$S021_WEB}"; fi
}

# Un criterio con test del Worker y test de render: los dos tienen que pasar.
s021_both() {
  local id="$1" n="$2" pat="$3" what="$4" out good=1
  out=$( (s002_test "$id" "$S021_API" "$n" "^$pat ") 2>&1 )
  printf '%s\n' "$out" | grep -q "^PASS $id" || { good=0; ev "$out"; }
  out=$( (s021_vitest "$id" "$pat" "x") 2>&1 )
  printf '%s\n' "$out" | grep -q "^PASS $id" || { good=0; ev "$out"; }
  if [ "$good" = 1 ]; then ok "$id"; ev "$what"; else ko "$id"; fi
}

# C8: ningún hexadecimal fuera de los tokens y los criterios de 003, 008, 010, 011, 018 y 020 pasaron en esta corrida.
s021_c8() {
  local out good=1 spec
  out=$( (s003_c5) 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S003-C5' || { good=0; ev "$out"; }
  for spec in S003 S008 S010 S011 S018 S020; do
    case "$failed_ids" in *" $spec-"*) good=0; ev "falló un criterio de $spec en esta corrida";; esac
    case "$passed_ids" in *" $spec-"*) ;; *) good=0; ev "no corrió ningún criterio de $spec";; esac
  done
  if [ "$good" = 1 ]; then ok S021-C8; ev "$(printf '%s\n' "$out" | sed -n 's/^ *| //p'); S003, S008, S010, S011, S018 y S020 en verde en esta corrida"; else ko S021-C8; fi
}

# C12: Meta trae el valor de las compras, la base lo guarda (null = no medido) y la migración 0007 lo declara.
s021_c12() {
  local sql=db/migrations/0007_purchase_value_and_decided_at.sql out good=1
  [ -f "$sql" ] || { ko S021-C12; ev "falta $sql"; return; }
  grep -qiE '^alter table ad_days add column purchase_value numeric' "$sql" || { good=0; ev "0007 no agrega ad_days.purchase_value"; }
  grep -qiE '^alter table recommendations add column decided_at timestamptz' "$sql" || { good=0; ev "0007 no agrega recommendations.decided_at"; }
  grep -qF 'action_values' src/connectors/meta.ts || { good=0; ev "el conector de Meta no pide action_values"; }
  out=$( (s002_test S021-C12 src/connectors/meta.test.ts 1 '^S021 ') 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S021-C12' || { good=0; ev "$out"; }
  out=$( (s002_test S021-C12 src/repo/supabase-021.test.ts 1 '^S021 ') 2>&1 )
  printf '%s\n' "$out" | grep -q '^PASS S021-C12' || { good=0; ev "$out"; }
  if [ "$good" = 1 ]; then ok S021-C12; ev "action_values → purchaseValue (sin compras 0, sin dato ausente); purchase_value null si no se midió; 0007 con purchase_value y decided_at"; else ko S021-C12; fi
}

s002_test S021-C1 "$S021_API" 2 '^C1 '
s002_test S021-C2 "$S021_API" 1 '^C2 '
s002_test S021-C3 "$S021_API" 1 '^C3 '
s002_test S021-C4 "$S021_API" 2 '^C4 '
s021_both S021-C5 1 C5 "Worker: los dos bloques vacíos con su motivo; render: estados vacíos sin tarjetas de indicadores"
s021_vitest S021-C6 C6 "Paid Growth y Store Conversion sin rótulo, campañas ordenadas con sus marcas y el embudo vacío con su texto"
s002_test S021-C7 "$S021_API" 1 '^C7 '
s021_both S021-C9 2 C9 "marca sin datos: ninguna cadena de ejemplo en la respuesta ni en 13 pantallas; el API no importa series ni contenido de ejemplo"
s021_both S021-C10 1 C10 "bandeja, agentes e informes desde la base; decidir en la bandeja va al API y muestra el estado guardado"
s002_test S021-C11 workers/daily/src/no-repeat.test.ts 3 '^C11 '
s021_c12
s021_c8

printf '%s pasan · %s fallan\n' "$passed" "$failed"
[ "$failed" = "0" ]
