import type { Finding } from "./alerts/spend-without-purchases.ts";

function money(n: number, currency: string): string {
  return `${Math.round(n * 100) / 100} ${currency}`;
}

export function renderAlert(findings: Finding[]): string | null {
  if (findings.length === 0) return null;
  const lines = findings.map(
    (f) => `- "${f.campaignName}": gastó ${money(f.spend, f.currency)} en ${f.days} días y no trajo ninguna compra.`,
  );
  return ["Ojo, hay plata saliendo sin ventas:", ...lines, "Revisala hoy: pausala o cambiá el anuncio."].join("\n");
}
