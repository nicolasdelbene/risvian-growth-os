// Proveedor contra el API de la marca (workers/api). El único archivo de web/src que habla con la red.
// El navegador solo manda el token de acceso de la marca; nunca recibe claves de la base.
import type { DashboardData, DateRange } from "./contract.ts";
import { fixtureProvider, type DataProvider } from "./provider.ts";
import type { ApiRecommendation, RecDecision, RecommendationsSource } from "./recommendations.ts";

export type ApiErrorKind = "sin-token" | "no-autorizado" | "sin-acceso" | "red" | "servidor" | "invalido";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  constructor(kind: ApiErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const isArr = Array.isArray;

/** Chequeo de forma mínimo: lo que las pantallas leen sin preguntar. */
export function isDashboardData(x: unknown): x is DashboardData {
  if (!isObj(x) || !isObj(x.brand) || !isObj(x.range) || !(x.priority === null || isObj(x.priority))) return false;
  if (typeof x.brand.id !== "string" || typeof x.brand.name !== "string" || typeof x.currency !== "string") return false;
  if (typeof x.range.from !== "string" || typeof x.range.to !== "string") return false;
  for (const k of ["kpis", "daily", "alerts", "notices", "modules", "agents", "actions", "reports"]) {
    if (!isArr(x[k])) return false;
  }
  const pg = x.paidGrowth;
  const sc = x.storeConversion;
  return isObj(pg) && isArr(pg.kpis) && isArr(pg.campaigns) && isObj(sc) && isArr(sc.kpis) && isArr(sc.funnel);
}

/** El fetch del navegador. Los tests inyectan uno falso. */
const browserFetch: typeof fetch = (input, init) => globalThis.fetch(input, init);

export function createApiProvider(opts: {
  baseUrl: string;
  getToken: () => string | null;
  /** Con sesión por email: la marca elegida viaja en `&brand=`. Con token de marca no hace falta. */
  getBrand?: () => string | null;
  fetch?: typeof fetch;
}): DataProvider {
  const base = opts.baseUrl.replace(/\/+$/, "");
  const send = opts.fetch ?? browserFetch;
  return {
    // La marca sale del token: el brandId del panel no viaja.
    async load(_brandId, range: DateRange) {
      const token = opts.getToken();
      if (!token) throw new ApiError("sin-token", "Falta el código de acceso.");
      const brand = opts.getBrand?.() ?? null;
      const url = `${base}/api/dashboard?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}${brand ? `&brand=${encodeURIComponent(brand)}` : ""}`;
      let res: Response;
      try {
        res = await send(url, { headers: { Authorization: `Bearer ${token}` } });
      } catch {
        throw new ApiError("red", "No pudimos conectar con el servidor. Revisá tu conexión y probá de nuevo.");
      }
      if (res.status === 401) throw new ApiError("no-autorizado", "El código de acceso no es válido o fue revocado.");
      if (res.status === 403) throw new ApiError("sin-acceso", "No tenés acceso a esa marca.");
      if (!res.ok) throw new ApiError("servidor", `El servidor respondió ${res.status}.`);
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      if (!isDashboardData(body)) throw new ApiError("invalido", "La respuesta del servidor no tiene el formato esperado.");
      return body;
    },
  };
}

const REC_STATUSES = ["proposed", "approved", "rejected"];

/** Chequeo de forma de una recomendación del API (spec 020). */
export function isApiRecommendation(x: unknown): x is ApiRecommendation {
  if (!isObj(x)) return false;
  for (const k of ["id", "agent", "title", "body", "windowStart", "windowEnd"]) if (typeof x[k] !== "string") return false;
  if (typeof x.status !== "string" || !REC_STATUSES.includes(x.status) || !isArr(x.evidence)) return false;
  return x.evidence.every(
    (e) => isObj(e) && typeof e.label === "string" && typeof e.value === "number" && typeof e.unit === "string" && isObj(e.window),
  );
}

/**
 * Spec 020: `GET /api/recommendations` y `POST /api/recommendations/:id`. La marca sale del acceso (token o
 * sesión + marca elegida); aprobar o rechazar solo cambia el estado guardado. Un 409 trae el estado actual.
 */
export function createRecommendationsClient(opts: {
  baseUrl: string;
  getToken: () => string | null;
  getBrand?: () => string | null;
  fetch?: typeof fetch;
}): RecommendationsSource {
  const base = opts.baseUrl.replace(/\/+$/, "");
  const send = opts.fetch ?? browserFetch;
  const call = async (path: string, init: RequestInit = {}): Promise<unknown> => {
    const token = opts.getToken();
    if (!token) throw new ApiError("sin-token", "Falta el código de acceso.");
    const brand = opts.getBrand?.() ?? null;
    const url = `${base}${path}${brand ? `?brand=${encodeURIComponent(brand)}` : ""}`;
    let res: Response;
    try {
      res = await send(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}) } });
    } catch {
      throw new ApiError("red", "No pudimos conectar con el servidor. Revisá tu conexión y probá de nuevo.");
    }
    if (res.status === 401) throw new ApiError("no-autorizado", "El código de acceso no es válido o fue revocado.");
    if (res.status === 403) throw new ApiError("sin-acceso", "No tenés acceso a esa marca.");
    if (!res.ok && res.status !== 409) throw new ApiError("servidor", `El servidor respondió ${res.status}.`);
    try {
      return await res.json();
    } catch {
      return null;
    }
  };
  return {
    async list() {
      const body = await call("/api/recommendations");
      const list = isObj(body) ? body.recommendations : null;
      if (!isArr(list) || !list.every(isApiRecommendation)) throw new ApiError("invalido", "La respuesta del servidor no tiene el formato esperado.");
      return list;
    },
    async decide(id: string, status: RecDecision) {
      const body = await call(`/api/recommendations/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ status }) });
      const rec = isObj(body) ? body.recommendation : null;
      if (!isApiRecommendation(rec)) throw new ApiError("invalido", "La respuesta del servidor no tiene el formato esperado.");
      return rec;
    },
  };
}

/** Con `VITE_API_URL` el panel usa el API; sin ella, el fixture sintético. */
export function chooseProvider(
  apiUrl: string | undefined,
  deps: { getToken: () => string | null; fetch?: typeof fetch },
): { mode: "api" | "fixture"; provider: DataProvider } {
  return apiUrl
    ? { mode: "api", provider: createApiProvider({ baseUrl: apiUrl, ...deps }) }
    : { mode: "fixture", provider: fixtureProvider };
}

// ---------- token de acceso, solo en sessionStorage ----------

export const TOKEN_KEY = "risvian.accessToken";

export function readToken(storage: Pick<Storage, "getItem">): string | null {
  return storage.getItem(TOKEN_KEY) || null;
}

export function saveToken(storage: Pick<Storage, "setItem">, token: string): void {
  storage.setItem(TOKEN_KEY, token);
}

export function clearToken(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(TOKEN_KEY);
}
