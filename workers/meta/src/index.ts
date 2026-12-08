import { callback, start, type Deps, type Env } from "./oauth.ts";

/** Enrutador puro: `Request` -> `Response`, con todo inyectado. */
export async function route(req: Request, env: Env, deps: Deps): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (req.method === "GET" && pathname === "/oauth/meta/start") return start(req, env, deps);
  if (req.method === "GET" && pathname === "/oauth/meta/callback") return callback(req, env, deps);
  return new Response("No encontrado", { status: 404 });
}

export { refreshIfDue } from "./refresh.ts";
export { memoryStore } from "./store.ts";
export type { Deps, Env } from "./oauth.ts";
