import type { AdDay } from "../types.ts";
import { detect } from "../alerts/spend-without-purchases.ts";
import { renderAlert } from "../render.ts";
import { deliver, type Notifier } from "./notifier.ts";
import { telegramNotifier } from "./telegram.ts";
import { emailNotifier } from "./email.ts";
import type { SentStore } from "./store.ts";

export function mask(value: string): string {
  return value.length <= 4 ? "***" : `***${value.slice(-2)}`;
}

/** Canales con configuración completa, Telegram primero. Devuelve también el destino enmascarado. */
export function buildChannels(env: Record<string, string | undefined>, f: typeof fetch) {
  const out: { notifier: Notifier; destination: string }[] = [];
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    out.push({
      notifier: telegramNotifier({ token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID, fetch: f }),
      destination: `telegram ${mask(env.TELEGRAM_CHAT_ID)}`,
    });
  }
  if (env.RESEND_API_KEY && env.EMAIL_FROM && env.EMAIL_TO) {
    out.push({
      notifier: emailNotifier({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM, to: env.EMAIL_TO, fetch: f }),
      destination: `email ${mask(env.EMAIL_TO)}`,
    });
  }
  return out;
}

/** Corrida diaria: arma el texto y, solo con `--send`, lo entrega. Devuelve el código de salida. */
export async function runDaily(args: {
  argv: string[];
  env: Record<string, string | undefined>;
  loadAdDays: () => Promise<AdDay[]>;
  fetch: typeof fetch;
  store: SentStore;
  today: string;
  log: (line: string) => void;
}): Promise<number> {
  const text = renderAlert(detect(await args.loadAdDays(), { minSpend: 10, windowDays: 7 }));
  const channels = buildChannels(args.env, args.fetch);
  const destinations = channels.map((c) => c.destination).join(", ") || "ningún canal configurado";
  if (!args.argv.includes("--send")) {
    args.log(text ?? "Sin alertas hoy.");
    args.log(`Sin --send: no se envió nada. Destino: ${destinations}`);
    return 0;
  }
  try {
    const r = await deliver(text, channels.map((c) => c.notifier), args.store, { today: args.today });
    if (r.skipped === "sin-texto") args.log("Sin alertas hoy: no se envió nada.");
    else if (r.skipped === "ya-enviado") args.log("Este aviso ya se envió hoy: no se reenvió.");
    else if (r.failed.length > 0) args.log(`Enviado por ${r.via} (falló ${r.failed.join(", ")}).`);
    else args.log(`Enviado por ${r.via}.`);
    return 0;
  } catch (e) {
    args.log(`No se pudo enviar: ${(e as Error).message}`);
    return 1;
  }
}
