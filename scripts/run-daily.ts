import { fetchOrders } from "../src/connectors/tiendanube.ts";
import { fetchAdDays } from "../src/connectors/meta.ts";
import { runDaily } from "../src/delivery/daily.ts";
import { fileStore } from "../src/delivery/store.ts";

const REQUIRED = ["META_ACCESS_TOKEN", "TN_ACCESS_TOKEN", "TN_STORE_ID", "META_AD_ACCOUNT_ID"] as const;

const missing = REQUIRED.filter((k) => !process.env[k]);
if (missing.length > 0) {
  console.error(`Faltan variables de entorno: ${missing.join(", ")}`);
  process.exit(1);
}

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const from = day(7);
const to = day(1);

const code = await runDaily({
  argv: process.argv.slice(2),
  env: process.env,
  loadAdDays: async () => {
    const [, adDays] = await Promise.all([
      fetchOrders({ storeId: process.env.TN_STORE_ID!, token: process.env.TN_ACCESS_TOKEN!, from, to }),
      fetchAdDays({ accountId: process.env.META_AD_ACCOUNT_ID!, token: process.env.META_ACCESS_TOKEN!, from, to }),
    ]);
    return adDays;
  },
  fetch,
  store: fileStore("data/sent.json"),
  today: day(0),
  log: (l) => console.log(l),
});
process.exit(code);
