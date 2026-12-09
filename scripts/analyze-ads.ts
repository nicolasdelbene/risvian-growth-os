import { fetchOrders } from "../src/connectors/tiendanube.ts";
import { fetchAdDays } from "../src/connectors/meta.ts";
import { claudeFromEnv } from "../src/llm/claude.ts";
import { previousRange } from "../src/report/facts.ts";
import { analyzeAds } from "../src/agents/ads-analyst/index.ts";
import { formatValue, sourceName } from "../src/agents/ads-analyst/evidence.ts";
import { supabaseRepository } from "../src/repo/supabase.ts";

// Agente Analista de Ads: últimos 7 días completos contra los 7 anteriores. Solo lee Meta y Tiendanube.
// Sin `--save` imprime y no escribe nada. Sin ANTHROPIC_API_KEY/LLM_MODEL usa el texto de plantilla.
const REQUIRED = ["META_ACCESS_TOKEN", "TN_ACCESS_TOKEN", "TN_STORE_ID", "META_AD_ACCOUNT_ID"] as const;
const SAVE = ["SUPABASE_URL", "SUPABASE_SERVICE_KEY", "BRAND_ID"] as const;

const env = process.env;
const save = process.argv.includes("--save");
const missing = [...REQUIRED, ...(save ? SAVE : [])].filter((k) => !env[k]);
if (missing.length > 0) {
  console.error(`Faltan variables de entorno: ${missing.join(", ")}`);
  process.exit(1);
}

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const range = { from: day(7), to: day(1) };
const from = previousRange(range).from;

try {
  const [orders, adDays] = await Promise.all([
    fetchOrders({ storeId: env.TN_STORE_ID!, token: env.TN_ACCESS_TOKEN!, from, to: range.to }),
    fetchAdDays({ accountId: env.META_AD_ACCOUNT_ID!, token: env.META_ACCESS_TOKEN!, from, to: range.to }),
  ]);
  const llm = env.ANTHROPIC_API_KEY && env.LLM_MODEL ? claudeFromEnv(env, fetch) : null;
  const out = await analyzeAds({ adDays, orders, params: { range }, llm });

  if (out.recommendations.length === 0) console.log("Sin recomendaciones: ninguna regla encontró nada en la ventana.");
  for (const r of out.recommendations) {
    console.log(`\n${r.priority}. ${r.title}\n${r.body}`);
    for (const e of r.evidence) console.log(`   · ${e.label}: ${formatValue(e)} (${sourceName(e.source)})`);
  }
  console.log(`\n[fuente: ${out.source} · intentos: ${out.attempts} · filas descartadas: ${out.analysis.ignored.adDays} de anuncios, ${out.analysis.ignored.orders} pedidos]`);
  for (const p of out.problems) console.log(`[rechazado] ${p}`);

  if (!save) {
    console.log("Sin --save: no se guardó nada.");
    process.exit(0);
  }
  const repo = supabaseRepository({ url: env.SUPABASE_URL!, key: env.SUPABASE_SERVICE_KEY!, fetch });
  await repo.saveRecommendations(env.BRAND_ID!, out.recommendations);
  console.log(`Guardadas ${out.recommendations.length} recomendaciones propuestas (las ya guardadas no se pisan).`);
} catch (e) {
  console.error(`No se pudo correr el analista: ${(e as Error).message}`);
  process.exit(1);
}
