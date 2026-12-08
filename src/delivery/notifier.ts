import type { SentStore } from "./store.ts";

export interface Notifier {
  name: string;
  send(text: string): Promise<void>;
}

export interface DeliverResult {
  sent: boolean;
  via?: string;
  skipped?: "sin-texto" | "ya-enviado";
  failed: string[];
}

/** Envía por el primer canal que responda; el resto es respaldo. Lanza si fallan todos. */
export async function deliver(
  text: string | null,
  notifiers: Notifier[],
  store: SentStore,
  opts: { today: string },
): Promise<DeliverResult> {
  if (text === null) return { sent: false, skipped: "sin-texto", failed: [] };
  if (store.has(opts.today, text)) return { sent: false, skipped: "ya-enviado", failed: [] };
  if (notifiers.length === 0) throw new Error("No hay canales configurados");
  const failed: string[] = [];
  for (const n of notifiers) {
    try {
      await n.send(text);
      store.add(opts.today, text);
      return { sent: true, via: n.name, failed };
    } catch {
      failed.push(n.name);
    }
  }
  throw new Error(`Fallaron todos los canales: ${failed.join(", ")}`);
}
