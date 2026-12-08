import { useState, type FormEvent } from "react";
import { Logo } from "../components/Layout.tsx";

export type AccessError = "vacio" | "rechazado";

export const ACCESS_MESSAGES: Record<AccessError, string> = {
  vacio: "Pegá el código de acceso que te pasamos para entrar.",
  rechazado: "Ese código no funciona: puede estar mal copiado o haber sido revocado. Pedí uno nuevo.",
};

/** Pantalla de acceso mínima: se pega el código de la marca y queda solo en esta pestaña. */
export function AccesoView({ error = null, onSubmit }: { error?: AccessError | null; onSubmit: (token: string) => void }) {
  const [value, setValue] = useState("");
  const [local, setLocal] = useState<AccessError | null>(null);
  const shown = local ?? error;

  function submit(e: FormEvent) {
    e.preventDefault();
    const token = value.trim();
    if (!token) {
      setLocal("vacio");
      return;
    }
    setLocal(null);
    onSubmit(token);
  }

  return (
    <main className="access">
      <section className="access-card" aria-labelledby="access-title">
        <span className="access-logo"><Logo /></span>
        <h1 id="access-title" className="access-title">Entrá al panel de tu marca</h1>
        <p className="access-text">Pegá el código de acceso de tu marca. Queda guardado solo en esta pestaña.</p>
        <form className="access-form" onSubmit={submit} noValidate>
          <label className="label" htmlFor="access-token">Código de acceso</label>
          <input
            id="access-token"
            className="access-field"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={shown ? "true" : undefined}
            aria-describedby={shown ? "access-error" : undefined}
          />
          {shown && (
            <p id="access-error" className="access-error" role="alert">
              <span className="state-mark" aria-hidden="true">!</span>
              <span>{ACCESS_MESSAGES[shown]}</span>
            </p>
          )}
          <button type="submit" className="btn btn-dark">Entrar</button>
        </form>
        <p className="access-foot">Si no tenés un código, pedíselo a quien te dio acceso a Risvian.</p>
      </section>
    </main>
  );
}
