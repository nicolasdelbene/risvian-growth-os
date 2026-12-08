import type { ExampleSource } from "../data/contract.ts";

type Marked = { source?: ExampleSource } | undefined;

/** Algo de lo que muestra la pantalla vino marcado `source: "example"`. */
export function isExample(...items: (Marked | Marked[])[]): boolean {
  return items.flat().some((x) => x?.source === "example");
}

/** Rótulo de lo que todavía no sale de los datos de la marca. Lo real nunca lo lleva. */
export function ExampleNote({ what, show = true }: { what: string; show?: boolean }) {
  if (!show) return null;
  return (
    <p className="example-note reveal" data-example="true">
      <span className="chip chip-example">Ejemplo</span>
      <span>{what} todavía no sale de los datos de tu tienda: lo que ves es de muestra.</span>
    </p>
  );
}
