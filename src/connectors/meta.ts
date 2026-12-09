import type { AdDay } from "../types.ts";
import { HttpError, readMetaErrorDetail } from "./http.ts";

interface RawAdRow {
  date_start: string;
  campaign_id: string;
  campaign_name: string;
  spend?: string | number;
  account_currency?: string;
  actions?: { action_type: string; value: string | number }[];
  action_values?: { action_type: string; value: string | number }[];
}

export function normalizeAdDays(raw: unknown, currency = ""): AdDay[] {
  if (!Array.isArray(raw)) return [];
  return (raw as RawAdRow[]).map((r) => {
    const purchase = (r.actions ?? []).find((a) => a.action_type === "purchase");
    const value = (r.action_values ?? []).find((a) => a.action_type === "purchase");
    const purchases = purchase ? Number(purchase.value) : 0;
    // Spec 021: el valor de las compras atribuidas. Sin compras vale 0; con compras y sin el dato, queda
    // ausente (no medido), nunca 0.
    const purchaseValue = value ? Number(value.value) : purchases === 0 ? 0 : undefined;
    return {
      date: r.date_start,
      campaignId: r.campaign_id,
      campaignName: r.campaign_name,
      spend: Number(r.spend ?? 0),
      purchases,
      ...(purchaseValue === undefined ? {} : { purchaseValue }),
      currency: r.account_currency ?? currency,
    };
  });
}

export async function fetchAdDays(args: {
  accountId: string;
  token: string;
  from: string;
  to: string;
  fetch?: typeof fetch;
}): Promise<AdDay[]> {
  const f = args.fetch ?? fetch;
  const out: AdDay[] = [];
  const id = args.accountId.startsWith("act_") ? args.accountId : `act_${args.accountId}`;
  const params = new URLSearchParams({
    level: "campaign",
    time_increment: "1",
    fields: "campaign_id,campaign_name,spend,actions,action_values,account_currency",
    time_range: JSON.stringify({ since: args.from, until: args.to }),
    limit: "500",
  });
  let url: string | undefined = `https://graph.facebook.com/v21.0/${id}/insights?${params}`;
  while (url) {
    const res: Response = await f(url, { headers: { Authorization: `Bearer ${args.token}` } });
    if (!res.ok) throw new HttpError(`Meta respondió ${res.status}`, res.status, await readMetaErrorDetail(res));
    const body = (await res.json()) as { data: unknown; paging?: { next?: string } };
    out.push(...normalizeAdDays(body.data));
    url = body.paging?.next;
  }
  return out;
}
