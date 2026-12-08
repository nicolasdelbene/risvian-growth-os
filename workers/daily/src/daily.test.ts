// Datos sintéticos. Ninguna llamada sale a la red: un único `fetch` falso atiende Tiendanube, Meta, Telegram y Resend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "../../../src/repo/memory.ts";
import { decryptCredential, encryptCredential } from "../../../src/crypto/credentials.ts";
import { loadBrandCredentials } from "./credentials.ts";
import { memoryDirectory, type ActiveBrand, type CredentialRow } from "./directory.ts";
import { memorySentStores } from "./store.ts";
import { runAllBrands, type RunDeps } from "./run.ts";
import { reconnectText } from "./notify.ts";
import { handleRequest } from "./index.ts";

const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const KEY = newKey();
const BOT = "bot-sintetico-canary-111";
const RESEND = "resend-sintetico-canary-222";
const CHANNELS = { TELEGRAM_BOT_TOKEN: BOT, RESEND_API_KEY: RESEND, EMAIL_FROM: "avisos@ejemplo.test" };

const ids = ["00000000-0000-0000-0000-0000000000a1", "00000000-0000-0000-0000-0000000000a2", "00000000-0000-0000-0000-0000000000a3"];
const tnToken = (i: number) => `tn-token-canary-${i}`;
const metaToken = (i: number) => `meta-token-canary-${i}`;
const chat = (i: number) => `chat-canary-${i}`;
const mail = (i: number) => `dueno-${i}@ejemplo.test`;

type Behavior = "ok" | "alert" | 401 | 403 | 500 | "throw";

interface World {
  tn: Behavior[];
  meta: Behavior[];
  sent: { channel: string; dest: string; text: string }[];
}

// Ocho días de una campaña que gasta sin comprar (alerta) o que compra (sin alerta).
function metaRows(alert: boolean) {
  const rows = [];
  for (let d = 2; d <= 9; d++) {
    rows.push({
      date_start: `2026-03-0${d}`,
      campaign_id: "c1",
      campaign_name: "Campaña sintética",
      spend: "20",
      account_currency: "ARS",
      actions: alert ? [] : [{ action_type: "purchase", value: "1" }],
    });
  }
  return rows;
}

function fakeFetch(w: World): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const fail = (b: Behavior, secret: string) => {
      if (b === "throw") throw new Error(`fetch failed ${url} ${secret}`);
      return new Response(`eco ${secret}`, { status: b as number });
    };
    let m = url.match(/api\.tiendanube\.com\/v1\/store-(\d)\//);
    if (m) {
      const b = w.tn[Number(m[1])];
      if (b !== "ok" && b !== "alert") return fail(b, tnToken(Number(m[1])));
      return Response.json([{ id: 1, created_at: "2026-03-05T10:00:00Z", payment_status: "paid", total: "100", currency: "ARS" }]);
    }
    m = url.match(/graph\.facebook\.com\/v21\.0\/act_(\d)\/insights/);
    if (m) {
      const b = w.meta[Number(m[1])];
      if (b !== "ok" && b !== "alert") return fail(b, metaToken(Number(m[1])));
      return Response.json({ data: metaRows(b === "alert") });
    }
    if (url.startsWith("https://api.telegram.org/")) {
      const body = JSON.parse(String(init?.body));
      w.sent.push({ channel: "telegram", dest: body.chat_id, text: body.text });
      return Response.json({ ok: true });
    }
    if (url.startsWith("https://api.resend.com/")) {
      const body = JSON.parse(String(init?.body));
      w.sent.push({ channel: "email", dest: body.to, text: body.text });
      return Response.json({ id: "x" });
    }
    throw new Error("red real no permitida en tests");
  }) as typeof fetch;
}

async function setup(n: number, key = KEY) {
  const brands: ActiveBrand[] = [];
  const credentials: Record<string, CredentialRow[]> = {};
  for (let i = 0; i < n; i++) {
    brands.push({ brandId: ids[i], name: `Marca ${i}`, notify: { telegram: { chatId: chat(i) }, email: { to: mail(i) } } });
    credentials[ids[i]] = [
      { source: "tiendanube", ciphertext: await encryptCredential(tnToken(i), key), storeOrAccountId: `store-${i}`, status: "ok" },
      { source: "meta", ciphertext: await encryptCredential(metaToken(i), key), storeOrAccountId: `act_${i}`, status: "ok" },
    ];
  }
  const directory = memoryDirectory({ brands, credentials });
  const repo = memoryRepository();
  const stores = memorySentStores();
  const logs: string[] = [];
  const deps = (w: World, iso: string): RunDeps => ({
    directory,
    repo,
    sentStore: (b) => stores.for(b),
    key,
    channels: CHANNELS,
    fetch: fakeFetch(w),
    now: () => new Date(iso),
    log: (l) => logs.push(l),
    days: 10,
  });
  return { directory, repo, stores, logs, deps };
}

const world = (tn: Behavior[], meta: Behavior[]): World => ({ tn, meta, sent: [] });

test("C2 encryptCredential/decryptCredential: ida y vuelta, otra clave falla, sin secreto en claro", async () => {
  const secret = "token-sintetico-de-prueba-123";
  const blob = await encryptCredential(secret, KEY);
  assert.equal(await decryptCredential(blob, KEY), secret);
  assert.ok(!blob.includes(secret));
  assert.ok(!atob(blob).includes(secret));
  await assert.rejects(decryptCredential(blob, newKey()), /no se pudo descifrar/);
  assert.notEqual(await encryptCredential(secret, KEY), blob, "cada cifrado usa un iv nuevo");
});

test("C2 loadBrandCredentials descifra y reporta sin valores la fuente que no se descifra", async () => {
  const { directory } = await setup(1);
  const ok = await loadBrandCredentials(directory, KEY, ids[0]);
  assert.equal(ok.meta?.token, metaToken(0));
  assert.equal(ok.tiendanube?.id, "store-0");
  const bad = await loadBrandCredentials(directory, newKey(), ids[0]);
  assert.equal(bad.meta, undefined);
  assert.equal(bad.problems.length, 2);
  assert.ok(!JSON.stringify(bad).includes("canary"));
});

test("C3 runAllBrands con 3 marcas y una falla de Meta: dos ok, la fallida error en sync_runs", async () => {
  const { repo, deps } = await setup(3);
  const results = await runAllBrands(deps(world(["ok", "ok", "ok"], ["ok", 500, "ok"]), "2026-03-10T11:00:00Z"));
  assert.deepEqual(results.map((r) => r.sync), ["ok", "error", "ok"]);
  for (const i of [0, 2]) {
    const runs = await repo.listSyncRuns(ids[i]);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].status, "ok");
    assert.equal((await repo.listAdDays(ids[i])).length, 8);
    assert.equal((await repo.listOrders(ids[i])).length, 1);
  }
  const [failed] = await repo.listSyncRuns(ids[1]);
  assert.equal(failed.status, "error");
  assert.match(failed.error ?? "", /Meta/);
  assert.deepEqual(results[1].needsReconnect, [], "un 500 no es credencial vencida");
});

test("C3 una marca sin credenciales queda error en sync_runs y no frena a las demás", async () => {
  const { repo, directory, deps } = await setup(2);
  directory.credentials[ids[0]] = [];
  const results = await runAllBrands(deps(world(["ok", "ok"], ["ok", "ok"]), "2026-03-10T11:00:00Z"));
  assert.deepEqual(results.map((r) => r.sync), ["error", "ok"]);
  const [run] = await repo.listSyncRuns(ids[0]);
  assert.equal(run.status, "error");
  assert.match(run.error ?? "", /faltan credenciales/);
});

test("C4 alerta: se guarda y se envía una vez; segunda corrida el mismo día no reenvía ni duplica; al día siguiente sí", async () => {
  const { repo, stores, deps } = await setup(1);
  const w = world(["ok"], ["alert"]);
  const first = await runAllBrands(deps(w, "2026-03-10T11:00:00Z"));
  assert.equal(first[0].alert, "enviado");
  assert.equal(w.sent.length, 1);
  assert.equal(w.sent[0].channel, "telegram");
  assert.equal(w.sent[0].dest, chat(0));
  assert.match(w.sent[0].text, /Campaña sintética/);
  const alerts = await repo.listAlerts(ids[0]);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].body, w.sent[0].text);

  const counts = async () => [
    (await repo.listAlerts(ids[0])).length,
    (await repo.listOrders(ids[0])).length,
    (await repo.listAdDays(ids[0])).length,
    stores.rows.size,
  ];
  const before = await counts();
  const second = await runAllBrands(deps(w, "2026-03-10T15:00:00Z"));
  assert.equal(second[0].alert, "ya-enviado");
  assert.equal(w.sent.length, 1);
  assert.deepEqual(await counts(), before);

  const next = await runAllBrands(deps(w, "2026-03-11T11:00:00Z"));
  assert.equal(next[0].alert, "enviado");
  assert.equal(w.sent.length, 2);
  assert.equal(w.sent[1].text, w.sent[0].text);
});

test("C5 sin alertas no se envía nada", async () => {
  const { repo, stores, deps } = await setup(2);
  const w = world(["ok", "ok"], ["ok", "ok"]);
  const results = await runAllBrands(deps(w, "2026-03-10T11:00:00Z"));
  assert.deepEqual(results.map((r) => r.alert), ["sin-texto", "sin-texto"]);
  assert.equal(w.sent.length, 0);
  assert.equal(stores.rows.size, 0);
  assert.equal((await repo.listAlerts(ids[0])).length, 0);
});

test("C6 credenciales rechazadas (401 Meta, 403 Tiendanube): needs_reconnect y un único aviso por día", async () => {
  const { directory, repo, deps } = await setup(2);
  const w = world(["ok", 403], [401, "ok"]);
  const r1 = await runAllBrands(deps(w, "2026-03-10T11:00:00Z"));
  assert.deepEqual(r1.map((r) => r.needsReconnect), [["meta"], ["tiendanube"]]);
  assert.equal(directory.credentials[ids[0]].find((c) => c.source === "meta")?.status, "needs_reconnect");
  assert.equal(directory.credentials[ids[0]].find((c) => c.source === "tiendanube")?.status, "ok");
  assert.equal(directory.credentials[ids[1]].find((c) => c.source === "tiendanube")?.status, "needs_reconnect");
  assert.equal((await repo.listSyncRuns(ids[0]))[0].status, "error");
  const notices = () => w.sent.filter((s) => s.text.startsWith("Risvian: no pude leer"));
  assert.equal(notices().length, 2);
  assert.equal(notices()[0].text, reconnectText("Marca 0", ["meta"]));
  assert.equal(notices()[1].text, reconnectText("Marca 1", ["tiendanube"]));

  await runAllBrands(deps(w, "2026-03-10T18:00:00Z"));
  assert.equal(notices().length, 2, "segunda corrida del día: sin aviso nuevo");
  await runAllBrands(deps(w, "2026-03-11T11:00:00Z"));
  assert.equal(notices().length, 4, "al día siguiente se avisa de nuevo");

  w.meta[0] = "ok";
  await runAllBrands(deps(w, "2026-03-12T11:00:00Z"));
  assert.equal(directory.credentials[ids[0]].find((c) => c.source === "meta")?.status, "ok", "vuelve a ok al leer bien");
});

test("C7 ningún token, clave ni destino aparece en logs, resultados, errores ni filas", async () => {
  const { repo, logs, deps } = await setup(3);
  // Falla de red con el token en el mensaje, eco del token en la respuesta y credencial rechazada.
  const w = world(["throw", "ok", 500], [401, "alert", "throw"]);
  const results = await runAllBrands(deps(w, "2026-03-10T11:00:00Z"));
  const failing = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("api.telegram.org") || url.includes("api.resend.com")) throw new Error(`fetch failed ${url} ${BOT} ${RESEND}`);
    return fakeFetch(world(["ok", "ok", "ok"], ["alert", "alert", "alert"]))(input);
  }) as typeof fetch;
  const results2 = await runAllBrands({ ...deps(w, "2026-03-11T11:00:00Z"), fetch: failing });
  assert.ok(results2.some((r) => /Fallaron todos los canales/.test(r.error ?? "")), "el caso de canales caídos se ejercita");

  let rows = "";
  for (const id of ids) rows += JSON.stringify([await repo.listSyncRuns(id), await repo.listAlerts(id)]);
  const health = await handleRequest(new Request("https://daily.ejemplo.test/health")).text();
  const output = [logs.join("\n"), JSON.stringify(results), JSON.stringify(results2), rows, health].join("\n");
  const secrets = [KEY, BOT, RESEND, ...[0, 1, 2].flatMap((i) => [tnToken(i), metaToken(i), chat(i), mail(i)])];
  for (const s of secrets) assert.ok(!output.includes(s), `filtró ${s}`);
  assert.ok(!output.includes("canary"));
  assert.ok(logs.length >= 6);
});

test("health responde ok sin datos y lo demás es 404", async () => {
  const res = handleRequest(new Request("https://daily.ejemplo.test/health"));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, service: "risvian-daily" });
  assert.equal(handleRequest(new Request("https://daily.ejemplo.test/")).status, 404);
});
