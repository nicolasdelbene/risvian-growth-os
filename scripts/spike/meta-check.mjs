// Prueba descartable: ¿una app propia en modo desarrollo puede leer cuentas y campañas de Meta?
// Uso: node --env-file=.env scripts/spike/meta-check.mjs
// Imprime solo un resumen; nunca imprime el token.
const token = process.env.META_ACCESS_TOKEN;
if (!token) { console.error("Falta META_ACCESS_TOKEN en .env"); process.exit(1); }
const V = "v21.0";
async function get(path, params = {}) {
  const url = new URL(`https://graph.facebook.com/${V}/${path}`);
  url.search = new URLSearchParams({ ...params, access_token: token });
  const r = await fetch(url);
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${j.error?.message ?? r.status}`);
  return j;
}
const accounts = (await get("me/adaccounts", { fields: "name,account_id,currency,account_status", limit: "50" })).data;
console.log(`Cuentas publicitarias visibles: ${accounts.length}`);
accounts.forEach((a, i) => console.log(`${i + 1}. ${a.name} (${a.currency}) estado=${a.account_status}`));
const pick = Number(process.env.META_ACCOUNT_INDEX ?? 1) - 1;
const acc = accounts[pick];
if (!acc) process.exit(0);
const ins = (await get(`act_${acc.account_id}/insights`, {
  level: "campaign", time_increment: "1", date_preset: "last_30d",
  fields: "campaign_name,spend,actions,date_start", limit: "500",
})).data;
const days = new Set(ins.map((x) => x.date_start));
const spend = ins.reduce((s, x) => s + Number(x.spend), 0);
const purchases = ins.reduce((s, x) => s + Number((x.actions ?? []).find((a) => a.action_type === "purchase")?.value ?? 0), 0);
console.log(`Cuenta "${acc.name}": ${ins.length} filas campaña-día, ${days.size} días, gasto ${spend.toFixed(2)} ${acc.currency}, compras ${purchases}`);
