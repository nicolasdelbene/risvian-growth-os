import { useState, type FormEvent } from "react";
import type { DateRange, PeriodId } from "../data/contract.ts";
import { addDays, FIRST_SELECTABLE, isValidRange, PERIODS, periodsFor, TODAY } from "../data/periods.ts";
import { formatWindow } from "../lib/format.ts";
import { Icon } from "./Icons.tsx";

export interface PeriodState {
  id: PeriodId;
  range: DateRange;
}

export function periodLabel(p: PeriodState): string {
  return p.id === "elegido" ? formatWindow(p.range.from, p.range.to) : PERIODS[p.id].label;
}

/** `today` y `demo` vienen de afuera: el fixture usa su fecha fija; el modo API, el día real. */
export function PeriodFilter({
  value,
  onChange,
  today = TODAY,
  demo = true,
}: {
  value: PeriodState;
  onChange: (p: PeriodState) => void;
  today?: string;
  demo?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>(value.range);
  const periods = periodsFor(today);
  const first = demo ? FIRST_SELECTABLE : addDays(today, -89);
  const valid = isValidRange(draft, today, first);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    onChange({ id: "elegido", range: draft });
    setOpen(false);
  }

  return (
    <div className="period">
      <span className="period-label">
        <Icon name="calendario" size={16} />
        Período
      </span>
      <div className="segmented" role="group" aria-label="Período">
        {(["semana", "mes"] as const).map((id) => (
          <button
            key={id}
            type="button"
            className="seg"
            aria-pressed={value.id === id}
            onClick={() => {
              setOpen(false);
              onChange({ id, range: periods[id].range });
            }}
          >
            {periods[id].label}
          </button>
        ))}
        <button
          type="button"
          className="seg"
          aria-pressed={value.id === "elegido"}
          aria-expanded={open}
          aria-controls="period-picker"
          onClick={() => {
            setDraft(value.range);
            setOpen((o) => !o);
          }}
        >
          {value.id === "elegido" ? formatWindow(value.range.from, value.range.to) : "Elegir período"}
          <Icon name="chevron" size={16} />
        </button>
      </div>
      <span className="period-range">{formatWindow(value.range.from, value.range.to)}</span>
      {open && (
        <form id="period-picker" className="picker" onSubmit={submit}>
          <label>
            <span className="label">Desde</span>
            <input
              type="date"
              min={first}
              max={today}
              value={draft.from}
              onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
              required
            />
          </label>
          <label>
            <span className="label">Hasta</span>
            <input
              type="date"
              min={first}
              max={today}
              value={draft.to}
              onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
              required
            />
          </label>
          <p className="picker-hint">{demo ? "Hay datos de ejemplo de los últimos 90 días." : "Podés elegir hasta 90 días hacia atrás."}</p>
          {!valid && <p className="picker-error" role="alert">Elegí un rango dentro de los últimos 90 días, con el inicio antes del fin.</p>}
          <div className="picker-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-dark btn-sm" disabled={!valid}>
              Aplicar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
