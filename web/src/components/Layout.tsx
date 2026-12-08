import type { ReactNode } from "react";

export type Route = "resumen" | "alertas" | "historial";

export const ROUTES: { id: Route; label: string; hash: string }[] = [
  { id: "resumen", label: "Resumen", hash: "#/resumen" },
  { id: "alertas", label: "Alertas", hash: "#/alertas" },
  { id: "historial", label: "Historial", hash: "#/historial" },
];

const ICONS: Record<Route, ReactNode> = {
  resumen: <path d="M4 13h6V4H4v9zm10 7h6V4h-6v16zM4 20h6v-4H4v4z" />,
  alertas: <path d="M12 3l9.5 17h-19L12 3zm0 6v5m0 3v.01" />,
  historial: <path d="M12 7v5l3.5 2M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8" />,
};

export function Logo() {
  return (
    <span className="logo">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="7" className="logo-tile" />
        <path d="M9 20V8h6.2a3.8 3.8 0 0 1 0 7.6H9m6 0l4 4.4" className="logo-glyph" />
      </svg>
      <span className="logo-word">risvian</span>
    </span>
  );
}

export function Sidebar({
  route,
  brandName,
  activeAlerts,
}: {
  route: Route;
  brandName: string | null;
  activeAlerts: number | null;
}) {
  const initials = brandName
    ? brandName
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
    : "··";
  return (
    <aside className="sidebar">
      <a className="logo-link" href="#/resumen" aria-label="Risvian, ir al resumen">
        <Logo />
      </a>
      <div className="brand-card">
        <span className="brand-avatar" aria-hidden="true">{initials}</span>
        <span className="brand-text">
          <span className="label label-on-dark">Marca activa</span>
          <span className="brand-name">{brandName ?? "Cargando…"}</span>
        </span>
      </div>
      <nav className="nav" aria-label="Secciones">
        <span className="label label-on-dark nav-title">Panel</span>
        <ul>
          {ROUTES.map((r) => (
            <li key={r.id}>
              <a href={r.hash} className="nav-link" aria-current={route === r.id ? "page" : undefined}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {ICONS[r.id]}
                </svg>
                <span>{r.label}</span>
                {r.id === "alertas" && activeAlerts ? (
                  <span className="nav-badge" aria-label={`${activeAlerts} activas`}>{activeAlerts}</span>
                ) : null}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <p className="sidebar-foot">Datos de ejemplo. Nada de lo que ves es real.</p>
    </aside>
  );
}

export function PageHeader({
  eyebrow,
  title,
  lead,
  aside,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  aside?: ReactNode;
}) {
  return (
    <header className="page-header reveal">
      <div>
        <p className="label">{eyebrow}</p>
        <h1 className="page-title">{title}</h1>
        {lead && <p className="page-lead">{lead}</p>}
      </div>
      {aside}
    </header>
  );
}
