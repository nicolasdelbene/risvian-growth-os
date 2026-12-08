// Capturas del panel en modo API (spec 010): pantalla de acceso, acceso rechazado y pantallas con datos
// del servidor sintético. Con el Chrome del sistema, vía CDP (sin dependencias). Uso:
//   node ../workers/api/... dev-server en :8787 y `VITE_API_URL=http://localhost:8787 npx vite --port 5199`
//   node scripts/capture-api.mjs [url-base] [carpeta-salida] [token-demo]
// Escribe api-<pantalla>-<ancho>.png y overflow-api.json.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:5199/";
const OUT = resolve(process.argv[3] ?? "../docs/screens");
const TOKEN = process.argv[4] ?? "demo-token-sintetico-local-0001";
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9334;
const WIDTHS = [1280, 375];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "risvian-cap-"))}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
  await sleep(200);
  try {
    wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl;
  } catch {}
}
if (!wsUrl) throw new Error("Chrome no respondió");
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { ok, ko } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? ko(new Error(msg.error.message)) : ok(msg.result);
  }
});
const send = (method, params = {}) => new Promise((ok, ko) => { const id = ++seq; pending.set(id, { ok, ko }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
const settle = () => evaluate(`new Promise(r => { const t = setInterval(() => { if (!document.querySelector('[role=status][aria-label]') && document.fonts.status === 'loaded') { clearInterval(t); r(true); } }, 50); setTimeout(() => { clearInterval(t); r(false); }, 6000); })`);
// Escribe en el campo como lo haría una persona (el setter nativo dispara el onChange de React) y envía.
const submitToken = (t) => evaluate(`(() => { const i = document.getElementById('access-token'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(t)}); i.dispatchEvent(new Event('input', { bubbles: true })); i.form.requestSubmit(); return true; })()`);

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

const SCREENS = [
  ["acceso", "#/prioridad", async () => evaluate("sessionStorage.clear()")],
  ["acceso-rechazado", "#/prioridad", async () => { await submitToken("codigo-sintetico-invalido-123"); await sleep(900); }],
  ["prioridad", "#/prioridad", async () => { await submitToken(TOKEN); await sleep(900); }],
  ["resumen", "#/resumen"],
  ["alertas", "#/alertas"],
  ["historial", "#/historial"],
  ["bandeja", "#/bandeja"],
  // Barra lateral oculta por la persona (en escritorio; a 375 px es el menú desplegable de siempre).
  ["resumen-menu-oculto", "#/resumen", async () => { await evaluate("localStorage.setItem('risvian.sidebar', 'oculto')"); await send("Page.reload"); await sleep(500); }],
];

const overflow = {};
for (const width of WIDTHS) {
  const base = { width, height: width < 768 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 768 };
  await send("Emulation.setDeviceMetricsOverride", base);
  await send("Page.navigate", { url: BASE });
  await sleep(500);
  await evaluate("sessionStorage.clear(); localStorage.clear()");
  for (const [name, hash, prep] of SCREENS) {
    if (prep) {
      await send("Page.navigate", { url: `${BASE}${hash}` });
      await sleep(400);
      await prep();
      if (name === "acceso") { await send("Page.reload"); await sleep(500); }
    } else {
      await send("Page.navigate", { url: `${BASE}${hash}` });
      await sleep(400);
    }
    await settle();
    await sleep(250);
    const sw = await evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)");
    const full = await evaluate("Math.ceil(document.documentElement.scrollHeight)");
    await send("Emulation.setDeviceMetricsOverride", { ...base, height: full });
    await sleep(150);
    const h = await evaluate("Math.ceil(document.documentElement.scrollHeight)");
    overflow[`api-${name}-${width}`] = { scrollWidth: sw, viewport: width };
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: h, scale: 1 } });
    await send("Emulation.setDeviceMetricsOverride", base);
    writeFileSync(join(OUT, `api-${name}-${width}.png`), Buffer.from(shot.data, "base64"));
    console.log(`api-${name}-${width}.png  alto ${h}  scrollWidth ${sw}`);
  }
}
writeFileSync(join(OUT, "overflow-api.json"), JSON.stringify(overflow, null, 2) + "\n");
ws.close();
chrome.kill();
