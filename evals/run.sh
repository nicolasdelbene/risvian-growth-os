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
  grep -qxF 'data/' .gitignore || { good=0; ev "data/ no está en .gitignore"; }
  for v in TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID RESEND_API_KEY EMAIL_FROM EMAIL_TO; do
    grep -qE "^$v=\$" .env.example 2>/dev/null || { good=0; ev "falta $v en .env.example"; }
  done
  git check-ignore -q data/sent.json || { good=0; ev "data/sent.json no queda ignorado"; }
  if [ "$good" = 1 ]; then ok S002-C9; ev "data/ ignorado y 5 variables en .env.example"; else ko S002-C9; fi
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
  # Solo se permiten name, main y compatibility_date como asignaciones; lo demás son comentarios.
  if grep -vE '^[[:space:]]*(#|$)' "$f" | grep -vE '^[[:space:]]*(name|main|compatibility_date)[[:space:]]*=' | grep -q .; then ko S004-C9; ev "wrangler.toml tiene líneas con valores inesperadas"; return; fi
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
  hits=$(grep -rnE '\bfetch\(|XMLHttpRequest|new WebSocket|sendBeacon|EventSource' web/src --include='*.ts' --include='*.tsx' | grep -vE '\.test\.tsx?:' || true)
  if [ -n "$hits" ]; then ko S008-C5; ev "llamadas de red en web/src: $hits"; return; fi
  s008_vitest S008-C5 src/screens/bandeja.test.tsx "aprobar/rechazar se reflejan en la cola de Prioridad, fetch/XHR espiados sin llamadas; web/src sin APIs de red"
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
  grep -qE '^crons[[:space:]]*=[[:space:]]*\["0 11 \* \* \*"\]' "$f" || { good=0; ev "no declara el cron de las 11:00 UTC"; }
  grep -qE '^\[triggers\]' "$f" || { good=0; ev "falta [triggers]"; }
  grep -iE '^[[:space:]]*[A-Za-z_]*(SECRET|TOKEN|KEY|PASSWORD)[A-Za-z_]*[[:space:]]*=' "$f" && { good=0; ev "asigna un secreto"; }
  grep -E 'EAA[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}|sb_secret_|=[[:space:]]*"[A-Za-z0-9+/=_-]{24,}"' "$f" && { good=0; ev "valor con forma de secreto"; }
  grep -E '=[[:space:]]*"[^"]+"' "$f" | grep -vE '^(name|main|compatibility_date)[[:space:]]*=' | grep -q . && { good=0; ev "una variable trae valor"; }
  if [ "$good" = 1 ]; then ok S009-C9; ev "$f declara crons = [\"0 11 * * *\"] y ninguna variable trae valor"; else ko S009-C9; fi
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

printf '%s pasan · %s fallan\n' "$passed" "$failed"
[ "$failed" = "0" ]
