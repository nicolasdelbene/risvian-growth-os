// Los pasos del ingreso por email, sin React: pedir el enlace, canjear la vuelta, retomar una sesión,
// renovarla y salir. Cada paso devuelve adónde va la persona. Cliente, almacenamiento y reloj se inyectan.
import type { Callback } from "./callback.ts";
import type { AuthClient, MyBrand } from "./client.ts";
import { challengeFor, newVerifier } from "./pkce.ts";
import { clearSession, loadSession, readBrand, saveBrand, saveSession, VERIFIER_KEY, type KV } from "./session.ts";

export type IngresoState = "inicial" | "enviado" | "sin-conexion" | "email-invalido" | "error" | "vencido" | "sesion-vencida" | "sin-marcas";

export type Landing =
  | { screen: "ingreso"; state: IngresoState }
  | { screen: "marcas"; brands: MyBrand[] }
  | { screen: "panel"; brand: MyBrand; brands: MyBrand[] };

export interface FlowDeps {
  client: AuthClient;
  storage: KV;
  now: () => number;
  random?: (a: Uint8Array) => Uint8Array;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function requestLink(deps: FlowDeps, rawEmail: string): Promise<IngresoState> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL.test(email)) return "email-invalido";
  const verifier = newVerifier(deps.random);
  deps.storage.setItem(VERIFIER_KEY, verifier);
  const r = await deps.client.requestLink(email, await challengeFor(verifier));
  return r === "ok" ? "enviado" : r === "red" ? "sin-conexion" : r === "invalido" ? "email-invalido" : "error";
}

/** Con la sesión guardada, pide las marcas de la persona y decide la pantalla. */
async function land(deps: FlowDeps, accessToken: string): Promise<Landing | "no-autorizado"> {
  const me = await deps.client.me(accessToken);
  if (me === "no-autorizado") return me;
  if (me === "red") return { screen: "ingreso", state: "sin-conexion" };
  if (me === "servidor") return { screen: "ingreso", state: "error" };
  if (me.brands.length === 0) {
    clearSession(deps.storage);
    return { screen: "ingreso", state: "sin-marcas" };
  }
  const stored = readBrand(deps.storage);
  const pick = me.brands.length === 1 ? me.brands[0] : me.brands.find((b) => b.id === stored);
  if (!pick) return { screen: "marcas", brands: me.brands };
  saveBrand(deps.storage, pick.id);
  return { screen: "panel", brand: pick, brands: me.brands };
}

export async function completeCallback(deps: FlowDeps, cb: NonNullable<Callback>): Promise<Landing> {
  const verifier = deps.storage.getItem(VERIFIER_KEY);
  deps.storage.removeItem(VERIFIER_KEY);
  if (cb.kind === "error" || !verifier) return { screen: "ingreso", state: "vencido" };
  const s = await deps.client.exchange(cb.code, verifier);
  if (s === "vencido") return { screen: "ingreso", state: "vencido" };
  if (s === "red") return { screen: "ingreso", state: "sin-conexion" };
  if (s === "servidor") return { screen: "ingreso", state: "error" };
  const saved = saveSession(deps.storage, s, deps.now());
  const r = await land(deps, saved.accessToken);
  return r === "no-autorizado" ? { screen: "ingreso", state: "vencido" } : r;
}

/** Renueva el access token con el refresh token. `false` borra la sesión: hay que volver a entrar. */
export async function refreshSession(deps: FlowDeps): Promise<boolean> {
  const cur = loadSession(deps.storage, deps.now());
  if (cur.status !== "active") return false;
  const s = await deps.client.refresh(cur.session.refreshToken);
  if (typeof s === "string") {
    if (s === "vencido") clearSession(deps.storage);
    return false;
  }
  saveSession(deps.storage, s, deps.now());
  return true;
}

/** Al abrir el panel: sesión guardada y vigente → sus marcas; vencida por inactividad → ingreso. */
export async function resume(deps: FlowDeps): Promise<Landing> {
  const cur = loadSession(deps.storage, deps.now());
  if (cur.status === "none") return { screen: "ingreso", state: "inicial" };
  if (cur.status === "expired") return { screen: "ingreso", state: "sesion-vencida" };
  const first = await land(deps, cur.session.accessToken);
  if (first !== "no-autorizado") return first;
  if (!(await refreshSession(deps))) {
    clearSession(deps.storage);
    return { screen: "ingreso", state: "sesion-vencida" };
  }
  const now = loadSession(deps.storage, deps.now());
  const again = now.status === "active" ? await land(deps, now.session.accessToken) : "no-autorizado";
  if (again === "no-autorizado") {
    clearSession(deps.storage);
    return { screen: "ingreso", state: "sesion-vencida" };
  }
  return again;
}

/** Cerrar sesión: el Worker revoca el refresh token y este navegador la borra aunque la red falle. */
export async function logout(deps: FlowDeps): Promise<void> {
  const cur = loadSession(deps.storage, deps.now());
  clearSession(deps.storage);
  if (cur.status === "active") {
    try {
      await deps.client.logout(cur.session.accessToken);
    } catch {
      // ya está borrada acá
    }
  }
}
