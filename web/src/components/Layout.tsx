import { useState, type ReactNode } from "react";
import type { ModuleInfo } from "../data/contract.ts";
import { href, MODULE_IDS, type Route } from "../lib/routes.ts";
import { Icon, type IconName } from "./Icons.tsx";

/** Nombre de cada módulo, para el menú y la ruta aun antes de que lleguen los datos. */
export const MODULE_NAMES: Record<(typeof MODULE_IDS)[number], string> = {
  "social-growth": "Social Growth",
  "paid-growth": "Paid Growth",
  "store-conversion": "Store Conversion",
  "seo-discovery": "SEO & Discovery",
  "customer-lifecycle": "Customer Lifecycle",
  merchandising: "Merchandising",
  retention: "Retention",
  "profit-intelligence": "Profit Intelligence",
};

export function routeTitle(route: Route): string {
  switch (route.name) {
    case "prioridad":
      return "Prioridad de la semana";
    case "resumen":
      return "Resumen del negocio";
    case "informes":
      return "Informes";
    case "alertas":
      return "Alertas";
    case "historial":
      return "Historial de avisos";
    case "bandeja":
      return "Bandeja de aprobaciones";
    case "agentes":
    case "agente":
      return "Agentes";
    case "modulo":
      return MODULE_NAMES[route.id];
  }
}

export function Logo() {
  // Logo oficial de Risvian (brand/logo/lockup): solo blanco o negro, nunca en color.
  return <img className="logo" src="/logo/lockup-blanco.svg" alt="Risvian" height="26" />;
}

interface NavItem {
  key: string;
  label: string;
  route: Route;
  icon: IconName;
  badge?: number | null;
  soon?: boolean;
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function Sidebar({
  route,
  brandName,
  modules,
  pendingCount,
  activeAlerts,
  open,
  onClose,
  onHide,
  demo = true,
  account,
}: {
  route: Route;
  brandName: string | null;
  modules: ModuleInfo[] | null;
  pendingCount: number | null;
  activeAlerts: number | null;
  open?: boolean;
  onClose?: () => void;
  /** Oculta la barra en escritorio (la persona la vuelve a mostrar desde el encabezado). */
  onHide?: () => void;
  /** Datos del fixture: muestra la nota de que nada es real. */
  demo?: boolean;
  /** Con sesión por email: cambiar de marca (si tiene más de una) y cerrar sesión. */
  account?: { onLogout: () => void; onSwitchBrand?: () => void };
}) {
  const [query, setQuery] = useState("");
  const status = (id: (typeof MODULE_IDS)[number]) => modules?.find((m) => m.id === id)?.status ?? null;
  const moduleItem = (id: (typeof MODULE_IDS)[number]): NavItem => ({
    key: id,
    label: MODULE_NAMES[id],
    route: { name: "modulo", id },
    icon: id,
    soon: status(id) === "proximamente",
  });
  const known = modules !== null;
  const sections: { title: string; items: NavItem[] }[] = [
    {
      title: "Resumen",
      items: [
        { key: "prioridad", label: "Prioridad de la semana", route: { name: "prioridad" }, icon: "prioridad" },
        { key: "resumen", label: "Resumen del negocio", route: { name: "resumen" }, icon: "resumen" },
        { key: "informes", label: "Informes", route: { name: "informes" }, icon: "informes" },
      ],
    },
    {
      title: "Módulos",
      items: known ? MODULE_IDS.filter((id) => status(id) === "activo").map(moduleItem) : MODULE_IDS.map(moduleItem),
    },
    ...(known ? [{ title: "Próximamente", items: MODULE_IDS.filter((id) => status(id) !== "activo").map(moduleItem) }] : []),
    {
      title: "Agentes",
      items: [
        { key: "agentes", label: "Agentes", route: { name: "agentes" }, icon: "agentes" },
        { key: "bandeja", label: "Bandeja de aprobaciones", route: { name: "bandeja" }, icon: "bandeja", badge: pendingCount },
      ],
    },
    {
      title: "Seguimiento",
      items: [
        { key: "alertas", label: "Alertas", route: { name: "alertas" }, icon: "alertas", badge: activeAlerts },
        { key: "historial", label: "Historial de avisos", route: { name: "historial" }, icon: "historial" },
      ],
    },
  ];

  const q = fold(query.trim());
  const filtered = sections
    .map((s) => ({ ...s, items: q ? s.items.filter((i) => fold(i.label).includes(q)) : s.items }))
    .filter((s) => s.items.length > 0);
  const current = href(route.name === "agente" ? { name: "agentes" } : route);

  return (
    <aside className="sidebar" data-open={open ? "true" : undefined} aria-label="Menú principal">
      <div className="sidebar-top">
        <a className="logo-link" href="#/prioridad" aria-label="Risvian, ir a la prioridad de la semana">
          <Logo />
        </a>
        {onHide && (
          <button type="button" className="icon-btn sidebar-hide" onClick={onHide} aria-label="Ocultar menú" title="Ocultar menú">
            <Icon name="panel" size={20} />
          </button>
        )}
        {onClose && (
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Cerrar menú">
            <Icon name="cerrar" size={20} />
          </button>
        )}
      </div>

      <label className="search">
        <Icon name="buscar" size={16} />
        <span className="visually-hidden">Buscar en el menú</span>
        <input
          type="search"
          placeholder="Buscar…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </label>

      <nav className="nav" aria-label="Secciones">
        {filtered.length === 0 && <p className="nav-empty">Nada coincide con «{query.trim()}».</p>}
        {filtered.map((s) => (
          <div key={s.title} className="nav-section">
            <span className="nav-title">{s.title}</span>
            <ul>
              {s.items.map((i) => {
                const target = href(i.route);
                return (
                  <li key={i.key}>
                    <a
                      href={target}
                      className={`nav-link${i.soon ? " nav-link-soon" : ""}`}
                      aria-current={current === target ? "page" : undefined}
                      onClick={onClose}
                    >
                      <Icon name={i.icon} />
                      <span className="nav-label">{i.label}</span>
                      {i.soon && <span className="visually-hidden">, Próximamente</span>}
                      {i.badge ? (
                        <span className="nav-badge" aria-label={`${i.badge} pendientes`}>
                          {i.badge}
                        </span>
                      ) : null}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="brand-card">
        <span className="brand-avatar" aria-hidden="true">
          {brandName ? brandName.split(" ").map((w) => w[0]).join("").slice(0, 2) : "··"}
        </span>
        <span className="brand-text">
          <span className="brand-name">{brandName ?? "Cargando…"}</span>
          <span className="brand-status">
            <span className="brand-dot" aria-hidden="true" />
            Marca activa
          </span>
        </span>
      </div>
      {account && (
        <div className="account-actions">
          {account.onSwitchBrand && (
            <button type="button" className="account-btn" onClick={account.onSwitchBrand}>Cambiar de marca</button>
          )}
          <button type="button" className="account-btn" onClick={account.onLogout}>Cerrar sesión</button>
        </div>
      )}
      {demo && <p className="sidebar-foot">Datos de ejemplo: nada de lo que ves es real.</p>}
    </aside>
  );
}

export function Topbar({
  brandName,
  section,
  periodLabel,
  pendingCount,
  approveHref = "#/bandeja",
  onMenu,
  sidebarHidden = false,
  onShowSidebar,
}: {
  brandName: string | null;
  section: string;
  periodLabel: string;
  pendingCount: number | null;
  /** Adónde lleva "Aprobar": la bandeja con el fixture; la Prioridad con recomendaciones reales (spec 020). */
  approveHref?: string;
  onMenu: () => void;
  /** En escritorio, la barra lateral está oculta por elección de la persona. */
  sidebarHidden?: boolean;
  onShowSidebar?: () => void;
}) {
  return (
    <header className="topbar">
      <button type="button" className="icon-btn menu-btn" onClick={onMenu} aria-label="Abrir menú">
        <Icon name="menu" size={20} />
      </button>
      {sidebarHidden && onShowSidebar && (
        <button type="button" className="icon-btn sidebar-show" onClick={onShowSidebar} aria-label="Mostrar menú" title="Mostrar menú">
          <Icon name="panel" size={20} />
        </button>
      )}
      <nav className="crumbs" aria-label="Ubicación">
        <ol>
          <li>{brandName ?? "Tienda"}</li>
          <li>{section}</li>
          <li aria-current="page">{periodLabel}</li>
        </ol>
      </nav>
      <div className="topbar-actions">
        <a className="btn btn-ghost btn-sm" href="#/informes">
          Ver informe
        </a>
        <a className="btn btn-dark btn-sm" href={approveHref}>
          Aprobar
          {pendingCount ? (
            <span className="btn-count" aria-label={`${pendingCount} pendientes`}>
              {pendingCount}
            </span>
          ) : null}
        </a>
      </div>
    </header>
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
