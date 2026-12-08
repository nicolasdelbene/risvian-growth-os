import type { Notifier } from "./notifier.ts";

export function emailNotifier(cfg: { apiKey: string; from: string; to: string; fetch: typeof fetch }): Notifier {
  return {
    name: "email",
    async send(text) {
      let res: Response;
      try {
        res = await cfg.fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: cfg.from, to: cfg.to, subject: "Aviso diario de Risvian", text }),
        });
      } catch {
        throw new Error("Email: no se pudo conectar");
      }
      if (!res.ok) throw new Error(`Email rechazó el envío (${res.status})`);
    },
  };
}
