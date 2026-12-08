import type { Notifier } from "./notifier.ts";

export function telegramNotifier(cfg: { token: string; chatId: string; fetch: typeof fetch }): Notifier {
  return {
    name: "telegram",
    async send(text) {
      let res: Response;
      try {
        res = await cfg.fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: cfg.chatId, text }),
        });
      } catch {
        throw new Error("Telegram: no se pudo conectar");
      }
      const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!res.ok || body?.ok !== true) throw new Error(`Telegram rechazó el envío (${res.status})`);
    },
  };
}
