import { fetchOrders } from "../src/connectors/tiendanube.ts";
import { fetchAdDays } from "../src/connectors/meta.ts";
import { claudeFromEnv } from "../src/llm/claude.ts";
import { previousRange } from "../src/report/facts.ts";
import { weeklyReport } from "../src/report/weekly.ts";
import { buildChannels } from "../src/delivery/daily.ts";
import { deliver } from "../src/delivery/notifier.ts";
import { fileStore } from "../src/delivery/store.ts";

// Informe semanal: últimos 7 días completos contra los 7 anteriores. Sin `--send` solo imprime.
const REQUIRED = ["META_ACCESS_TOKEN", "TN_ACCESS_TOKEN", "TN_STORE_ID", "META_AD_ACCOUNT_ID", "ANTHROPIC_API_KEY", "LLM_MODEL"] as const;

const missing = REQUIRED.filter((k) => !process.env[k]);
if (missing.length > 0) {
  console.error(`Faltan variables de entorno: ${missing.join(", ")}`);
  process.exit(1);
}

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const range = { from: day(7), to: day(1) };
const from = previousRange(range).from;
const env = process.env;

try {
  const [orders, adDays] = await Promise.all([
    fetchOrders({ storeId: env.TN_STORE_ID!, token: env.TN_ACCESS_TOKEN!, from, to: range.to }),
    fetchAdDays({ accountId: env.META_AD_ACCOUNT_ID!, token: env.META_ACCESS_TOKEN!, from, to: range.to }),
  ]);
  const report = await weeklyReport({ orders, adDays, range, llm: claudeFromEnv(env, fetch) });
  console.log(report.text);
  console.log(`\n[fuente: ${report.source} · intentos: ${report.attempts}]`);
  for (const p of report.problems) console.log(`[rechazado] ${p}`);

  const channels = buildChannels(env, fetch);
  if (!process.argv.includes("--send")) {
    console.log(`Sin --send: no se envió nada. Destino: ${channels.map((c) => c.destination).join(", ") || "ningún canal configurado"}`);
    process.exit(0);
  }
  const r = await deliver(report.text, channels.map((c) => c.notifier), fileStore("data/sent.json"), { today: day(0) });
  console.log(r.skipped === "ya-enviado" ? "Este informe ya se envió hoy: no se reenvió." : `Enviado por ${r.via}.`);
} catch (e) {
  console.error(`No se pudo generar o enviar el informe: ${(e as Error).message}`);
  process.exit(1);
}
