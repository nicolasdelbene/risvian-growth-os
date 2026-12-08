// PostgREST directo, sin librería. Los errores son genéricos: nunca llevan la clave, la URL ni la respuesta.
export interface RestConfig {
  url: string;
  key: string;
  fetch: typeof fetch;
}

export function rest(cfg: RestConfig) {
  const base = `${cfg.url.replace(/\/+$/, "")}/rest/v1`;
  return async function call(table: string, query: string, init: { method: string; body?: unknown; prefer?: string }) {
    const headers: Record<string, string> = { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.prefer) headers.Prefer = init.prefer;
    let res: Response;
    try {
      res = await cfg.fetch(`${base}/${table}${query}`, {
        method: init.method,
        headers,
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      });
    } catch {
      throw new Error(`Supabase no respondió (${table})`);
    }
    if (!res.ok) throw new Error(`Supabase respondió ${res.status} (${table})`);
    return res;
  };
}

export const eq = (v: string) => `eq.${encodeURIComponent(v)}`;
