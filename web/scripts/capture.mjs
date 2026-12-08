// Capturas de cada pantalla a 1280 y 375 px con el Chrome del sistema, vía CDP (sin Playwright).
// Uso: con `npm run dev` o `npm run preview` corriendo,
//   node scripts/capture.mjs [url-base] [carpeta-salida]
// Escribe <pantalla>-<ancho>.png y overflow.json (ancho real del documento a cada ancho).
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:5188/";
const OUT = resolve(process.argv[3] ?? "../docs/screens");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;

export const SCREENS = [
  ["prioridad", "#/prioridad"],
  ["informes", "#/informes"],
  ["modulo-paid-growth", "#/modulos/paid-growth"],
  ["modulo-store-conversion", "#/modulos/store-conversion"],
  ["modulo-no-disponible", "#/modulos/social-growth"],
  ["agentes", "#/agentes"],
  ["agente", "#/agentes/analista-ads"],
  ["agente-creativo", "#/agentes/creativo"],
  ["bandeja", "#/bandeja"],
  ["resumen", "#/resumen"],
  ["alertas", "#/alertas"],
  ["historial", "#/historial"],
];
const WIDTHS = [1280, 375];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  "--headless=new",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), "risvian-cap-"))}`,
  "--no-first-run",
  "--hide-scrollbars",
  "about:blank",
], { stdio: "ignore" });

let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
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
    const { resolve: ok, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : ok(msg.result);
  }
});
const send = (method, params = {}) =>
  new Promise((ok, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: ok, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

const overflow = {};
for (const width of WIDTHS) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: width < 768 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 768 });
  for (const [name, hash] of SCREENS) {
    await send("Page.navigate", { url: `${BASE}${hash}` });
    await sleep(400);
    await evaluate(`new Promise(r => { const t = setInterval(() => { if (!document.querySelector('[role=status][aria-label]') && document.fonts.status === 'loaded') { clearInterval(t); r(true); } }, 50); setTimeout(() => { clearInterval(t); r(false); }, 6000); })`);
    await sleep(250);
    const sw = await evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)");
    // La ventana se estira al alto de la página: así la barra lateral (100vh) acompaña la captura entera.
    const full = await evaluate("Math.ceil(document.documentElement.scrollHeight)");
    await send("Emulation.setDeviceMetricsOverride", { width, height: full, deviceScaleFactor: 1, mobile: width < 768 });
    await sleep(150);
    const h = await evaluate("Math.ceil(document.documentElement.scrollHeight)");
    overflow[`${name}-${width}`] = { scrollWidth: sw, viewport: width };
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: h, scale: 1 },
    });
    await send("Emulation.setDeviceMetricsOverride", { width, height: width < 768 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 768 });
    writeFileSync(join(OUT, `${name}-${width}.png`), Buffer.from(shot.data, "base64"));
    console.log(`${name}-${width}.png  alto ${h}  scrollWidth ${sw}`);
  }
}
writeFileSync(join(OUT, "overflow.json"), JSON.stringify(overflow, null, 2) + "\n");
ws.close();
chrome.kill();
