import type { AdDay } from "../types.ts";

export interface Finding {
  campaignId: string;
  campaignName: string;
  spend: number;
  currency: string;
  days: number;
}

export function detect(
  adDays: AdDay[],
  opts: { minSpend: number; windowDays: number },
): Finding[] {
  const dates = [...new Set(adDays.map((d) => d.date))].sort().slice(-opts.windowDays);
  const byCampaign = new Map<string, Finding & { purchases: number }>();
  for (const d of adDays) {
    if (!dates.includes(d.date)) continue;
    const f = byCampaign.get(d.campaignId) ?? {
      campaignId: d.campaignId,
      campaignName: d.campaignName,
      spend: 0,
      currency: d.currency,
      days: dates.length,
      purchases: 0,
    };
    f.spend += d.spend;
    f.purchases += d.purchases;
    byCampaign.set(d.campaignId, f);
  }
  return [...byCampaign.values()]
    .filter((f) => f.spend >= opts.minSpend && f.purchases === 0)
    .map(({ purchases: _p, ...f }) => f);
}
