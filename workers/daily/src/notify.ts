import type { Notifier } from "../../../src/delivery/notifier.ts";
import { telegramNotifier } from "../../../src/delivery/telegram.ts";
import { emailNotifier } from "../../../src/delivery/email.ts";
import type { NotifyConfig, Source } from "./directory.ts";

/** Claves de los canales: una por Worker, compartidas por todas las marcas. Los destinos vienen de `brands.notify`. */
export interface ChannelEnv {
  TELEGRAM_BOT_TOKEN?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

/** Canales de una marca, Telegram primero. Un canal entra solo con su clave y su destino completos. */
export function buildNotifiers(notify: NotifyConfig, env: ChannelEnv, f: typeof fetch): Notifier[] {
  const out: Notifier[] = [];
  if (env.TELEGRAM_BOT_TOKEN && notify.telegram?.chatId) {
    out.push(telegramNotifier({ token: env.TELEGRAM_BOT_TOKEN, chatId: notify.telegram.chatId, fetch: f }));
  }
  if (env.RESEND_API_KEY && env.EMAIL_FROM && notify.email?.to) {
    out.push(emailNotifier({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM, to: notify.email.to, fetch: f }));
  }
  return out;
}

const LABEL: Record<Source, string> = { tiendanube: "Tiendanube", meta: "Meta" };

/** Aviso de reconexión: corto, sin datos de la credencial. Mismo texto todo el día, así se envía una vez. */
export function reconnectText(brandName: string, sources: Source[]): string {
  const which = sources.map((s) => LABEL[s]).join(" y ");
  return [
    `Risvian: no pude leer los datos de ${which} de ${brandName}: el permiso venció o fue revocado.`,
    `Volvé a conectar ${sources.length > 1 ? "las cuentas" : "la cuenta"} para que el aviso diario siga llegando.`,
  ].join("\n");
}
