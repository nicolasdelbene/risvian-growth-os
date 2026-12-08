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

printf '%s pasan · %s fallan\n' "$passed" "$failed"
[ "$failed" = "0" ]
