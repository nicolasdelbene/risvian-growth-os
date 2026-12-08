import { useState, type FormEvent } from "react";
import type { MyBrand } from "../auth/client.ts";
import type { IngresoState } from "../auth/flow.ts";
import { Logo } from "../components/Layout.tsx";

/** El aviso de cada estado del ingreso. Ninguno revela si un email tiene acceso. */
export const INGRESO_MESSAGES: Record<Exclude<IngresoState, "inicial" | "enviado">, string> = {
  "sin-conexion": "No pudimos conectarnos. Revisá tu conexión y probá de nuevo.",
  "email-invalido": "Escribí un email válido, por ejemplo nombre@tumarca.com.",
  error: "Algo falló de nuestro lado. Probá de nuevo en unos minutos.",
  vencido: "El enlace venció, ya se usó o se abrió en otro navegador. Pedí uno nuevo desde acá.",
  "sesion-vencida": "Tu sesión venció. Entrá de nuevo con tu email.",
  "sin-marcas": "Tu email todavía no tiene una marca asignada. Pedile acceso a quien te invitó a Risvian.",
};

/** Pantalla de ingreso: email → "Revisá tu correo". Sin contraseña. */
export function IngresoView({
  state,
  email: sentTo = "",
  busy = false,
  onSubmit,
  onReset,
  onUseToken,
}: {
  state: IngresoState;
  email?: string;
  busy?: boolean;
  onSubmit: (email: string) => void;
  onReset?: () => void;
  onUseToken?: () => void;
}) {
  const [value, setValue] = useState(sentTo);
  const [local, setLocal] = useState<"email-invalido" | null>(null);
  const message = local ? INGRESO_MESSAGES[local] : state !== "inicial" && state !== "enviado" ? INGRESO_MESSAGES[state] : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      setLocal("email-invalido");
      return;
    }
    setLocal(null);
    onSubmit(value.trim());
  }

  if (state === "enviado") {
    return (
      <main className="access">
        <section className="access-card" aria-labelledby="login-title" aria-live="polite">
          <span className="access-logo"><Logo /></span>
          <h1 id="login-title" className="access-title">Revisá tu correo</h1>
          <p className="access-text">
            Si <strong className="access-email">{sentTo || "ese email"}</strong> tiene acceso a Risvian, te mandamos un enlace para entrar.
          </p>
          <ul className="access-steps">
            <li>Abrilo en este mismo navegador.</li>
            <li>Vence en una hora y sirve una sola vez.</li>
            <li>Si no llega en unos minutos, mirá en spam o pedí otro.</li>
          </ul>
          <button type="button" className="btn btn-ghost" onClick={onReset}>Usar otro email</button>
        </section>
      </main>
    );
  }

  return (
    <main className="access">
      <section className="access-card" aria-labelledby="login-title">
        <span className="access-logo"><Logo /></span>
        <h1 id="login-title" className="access-title">Entrá al panel de tu marca</h1>
        <p className="access-text">Escribí tu email y te mandamos un enlace para entrar. Sin contraseña.</p>
        <form className="access-form" onSubmit={submit} noValidate>
          <label className="label" htmlFor="login-email">Email</label>
          <input
            id="login-email"
            className="access-field access-field-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            placeholder="nombre@tumarca.com"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={message ? "true" : undefined}
            aria-describedby={message ? "login-msg" : undefined}
          />
          {message && (
            <p id="login-msg" className="access-error" role="alert" data-state={local ?? state}>
              <span className="state-mark" aria-hidden="true">!</span>
              <span>{message}</span>
            </p>
          )}
          <button type="submit" className="btn btn-dark" disabled={busy}>
            {busy ? "Enviando…" : "Mandame el enlace"}
          </button>
        </form>
        {onUseToken && (
          <p className="access-foot">
            ¿Tenés un código de acceso de tu marca?{" "}
            <button type="button" className="link-btn" onClick={onUseToken}>Entrar con el código</button>
          </p>
        )}
      </section>
    </main>
  );
}

/** Mientras se canjea el enlace o se leen las marcas. */
export function IngresandoView() {
  return (
    <main className="access">
      <section className="access-card" aria-busy="true" aria-labelledby="login-title">
        <span className="access-logo"><Logo /></span>
        <h1 id="login-title" className="access-title">Entrando…</h1>
        <p className="access-text">Estamos validando tu enlace.</p>
      </section>
    </main>
  );
}

/** Selector de marca para quien es miembro de más de una. */
export function MarcasView({ brands, onPick, onLogout }: { brands: MyBrand[]; onPick: (b: MyBrand) => void; onLogout: () => void }) {
  return (
    <main className="access">
      <section className="access-card" aria-labelledby="brands-title">
        <span className="access-logo"><Logo /></span>
        <h1 id="brands-title" className="access-title">¿Qué marca querés ver?</h1>
        <p className="access-text">Tenés acceso a {brands.length} marcas. Podés cambiar después desde el panel.</p>
        <ul className="brand-list">
          {brands.map((b) => (
            <li key={b.id}>
              <button type="button" className="brand-pick" onClick={() => onPick(b)}>
                <span>{b.name}</span>
                <span aria-hidden="true">→</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="access-foot">
          <button type="button" className="link-btn" onClick={onLogout}>Cerrar sesión</button>
        </p>
      </section>
    </main>
  );
}
