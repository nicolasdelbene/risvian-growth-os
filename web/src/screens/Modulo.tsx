import { ExampleNote, isExample } from "../components/ExampleNote.tsx";
import { ActionChip } from "../components/Evidence.tsx";
import { Icon } from "../components/Icons.tsx";
import { KpiCard } from "../components/KpiCard.tsx";
import { MODULE_NAMES, PageHeader } from "../components/Layout.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData, ModuleId, ModuleInfo } from "../data/contract.ts";
import { formatCount, formatCurrency, formatRate, formatRatio, formatWindow } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";
import { agentName } from "./Prioridad.tsx";

export function ModuloView({ id, state, onRetry }: { id: ModuleId; state: Load<DashboardData>; onRetry?: () => void }) {
  const mod = state.status === "ready" ? state.data.modules.find((m) => m.id === id) : undefined;
  const soon = mod?.status === "proximamente";
  return (
    <>
      <PageHeader
        eyebrow={soon ? "Módulo no disponible" : "Módulo"}
        title={MODULE_NAMES[id]}
        lead={mod?.summary}
        aside={mod ? soon ? <span className="chip chip-later">Próximamente</span> : <span className="chip chip-live"><span className="chip-dot" aria-hidden="true" />Activo</span> : undefined}
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && mod && (soon ? <ModuloNoDisponible mod={mod} data={state.data} /> : <ModuloActivo mod={mod} data={state.data} />)}
    </>
  );
}

function ModuloNoDisponible({ mod, data }: { mod: ModuleInfo; data: DashboardData }) {
  const active = data.modules.filter((m) => m.status === "activo");
  return (
    <section className="card unavailable reveal" style={{ animationDelay: "80ms" }} data-testid="modulo-no-disponible">
      <div className="unavailable-head">
        <span className="unavailable-icon" aria-hidden="true"><Icon name={mod.id} size={26} /></span>
        <div>
          <h2 className="card-title">{mod.name} todavía no está disponible</h2>
          <p className="unavailable-text">
            Lo estamos preparando. Mientras tanto no mostramos números acá: preferimos una pantalla vacía antes que datos
            que parezcan reales y no lo son.
          </p>
        </div>
      </div>
      <div className="unavailable-cols">
        <div>
          <p className="label">Qué va a hacer</p>
          <ul className="ticks">
            {mod.willDo.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="label">Qué va a necesitar</p>
          <ul className="ticks ticks-plain">
            {mod.needs.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="label">Quién va a trabajar acá</p>
          <ul className="ticks ticks-plain">
            {mod.agentIds.map((a) => (
              <li key={a}>
                <a href={`#/agentes/${a}`}>{agentName(data, a)}</a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="unavailable-foot">
        Hoy están activos{" "}
        {active.map((m, i) => (
          <span key={m.id}>
            {i > 0 && " y "}
            <a href={`#/modulos/${m.id}`}>{m.name}</a>
          </span>
        ))}
        .
      </p>
    </section>
  );
}

/** Spec 021: lo que la pantalla dice cuando el período no tiene datos o algo no se mide todavía. */
export const EMPTY_PAID = {
  title: "Todavía no hay anuncios en este período",
  text: "No encontramos gasto ni compras de Meta entre estas fechas. Probá con otro período o revisá que la cuenta de anuncios siga conectada.",
};
export const EMPTY_STORE = {
  title: "Todavía no hay pedidos en este período",
  text: "No encontramos pedidos de Tiendanube entre estas fechas. Probá con otro período o revisá que la tienda siga conectada.",
};
export const NO_FUNNEL = "Todavía no medimos visitas: falta conectar la analítica de la tienda";
export const NO_MODULE_ACTIONS = "Todavía no hay propuestas de los agentes para este módulo.";

function ModuloActivo({ mod, data }: { mod: ModuleInfo; data: DashboardData }) {
  const paid = mod.id === "paid-growth";
  const block = paid ? data.paidGrowth : data.storeConversion;
  const kpis = block.kpis;
  const actions = data.actions.filter((a) => a.moduleId === mod.id);
  const empty = paid ? EMPTY_PAID : EMPTY_STORE;
  return (
    <>
      <ExampleNote what={`${mod.name}`} show={isExample(mod, block, actions)} />
      {block.empty ? (
        <div className="reveal" style={{ animationDelay: "80ms" }} data-empty={block.empty}>
          <EmptyState title={empty.title}>{empty.text}</EmptyState>
        </div>
      ) : (
        <section className="reveal" style={{ animationDelay: "80ms" }} aria-label="Indicadores del módulo">
          <div className="kpi-grid kpi-grid-3">
            {kpis.map((k, i) => (
              <KpiCard key={k.id} kpi={k} featured={i === 0} showSpark />
            ))}
          </div>
        </section>
      )}
      <div className="module-grid reveal" style={{ animationDelay: "160ms" }}>
        {paid ? !block.empty && <Campaigns data={data} /> : <Funnel data={data} />}
        <section className="card panel" aria-labelledby="mod-actions">
          <p className="label">De los agentes</p>
          <h2 id="mod-actions" className="card-title">Propuestas del módulo</h2>
          {actions.length === 0 ? (
            <p className="queue-meta">{NO_MODULE_ACTIONS}</p>
          ) : (
            <ul className="queue-list">
              {actions.map((a) => (
                <li key={a.id} className="queue-item">
                  <span className="queue-text">
                    <span className="queue-title">{a.title}</span>
                    <span className="queue-meta">{agentName(data, a.agentId)}</span>
                  </span>
                  <ActionChip status={a.status} />
                </li>
              ))}
            </ul>
          )}
          <a className="btn btn-link queue-link" href="#/bandeja">Decidir en la bandeja →</a>
        </section>
      </div>
    </>
  );
}

function Campaigns({ data }: { data: DashboardData }) {
  const rows = data.paidGrowth.campaigns;
  return (
    <section className="card panel" aria-labelledby="camp-title">
      <p className="label">{formatWindow(data.range.from, data.range.to)}</p>
      <h2 id="camp-title" className="card-title">Campañas, de la que más devuelve a la que menos</h2>
      <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="camp-title">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Campaña</th>
              <th scope="col" className="num">Gasto</th>
              <th scope="col" className="num">Compras</th>
              <th scope="col" className="num">Retorno</th>
              <th scope="col" className="num">Costo por compra</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className={c.flag === "sin-compras" ? "row-flag" : undefined} data-flag={c.flag ?? "ninguna"}>
                <th scope="row">{c.name}</th>
                <td className="num">{formatCurrency(c.spend, data.currency)}</td>
                <td className="num">{formatCount(c.purchases)}</td>
                <td className="num">
                  {c.efficiency === null ? (
                    <span className="ratio" title="Meta no informó el valor de estas compras">Sin dato</span>
                  ) : (
                    <span className={`ratio ${c.flag ? "ratio-low" : "ratio-ok"}`}>{formatRatio(c.efficiency)}</span>
                  )}
                </td>
                <td className="num">{c.cpa === null ? "—" : formatCurrency(c.cpa, data.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Funnel({ data }: { data: DashboardData }) {
  const steps = data.storeConversion.funnel;
  const top = steps[0]?.count || 1;
  return (
    <section className="card panel" aria-labelledby="funnel-title">
      <p className="label">{formatWindow(data.range.from, data.range.to)}</p>
      <h2 id="funnel-title" className="card-title">De la visita a la compra</h2>
      {steps.length === 0 ? (
        <p className="queue-meta" data-testid="embudo-vacio">{NO_FUNNEL}.</p>
      ) : (
      <ol className="funnel">
        {steps.map((s) => (
          <li key={s.label} className="funnel-step">
            <div className="funnel-row">
              <span className="funnel-label">{s.label}</span>
              <span className="funnel-count">{formatCount(s.count)}</span>
            </div>
            <div className="funnel-track" aria-hidden="true">
              <span className="funnel-bar" style={{ width: `${Math.max(2, (s.count / top) * 100)}%` }} />
            </div>
            {s.rateFromPrev !== null && <span className="funnel-rate">{formatRate(s.rateFromPrev)} del paso anterior</span>}
          </li>
        ))}
      </ol>
      )}
    </section>
  );
}
