import type { ReactNode } from "react";

export function LoadingState({ label = "Cargando datos" }: { label?: string }) {
  return (
    <div className="state-loading" role="status" aria-live="polite" aria-label={label}>
      <div className="kpi-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card skeleton-card">
            <span className="skeleton" style={{ width: "52%", height: 12 }} />
            <span className="skeleton" style={{ width: "74%", height: 34, marginTop: 20 }} />
            <span className="skeleton" style={{ width: "38%", height: 12, marginTop: 20 }} />
          </div>
        ))}
      </div>
      <div className="card skeleton-card" aria-hidden="true">
        <span className="skeleton" style={{ width: "30%", height: 14 }} />
        <span className="skeleton" style={{ width: "100%", height: 180, marginTop: 24 }} />
      </div>
      <p className="visually-hidden">{label}…</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card state-card state-error" role="alert">
      <span className="state-mark" aria-hidden="true">!</span>
      <h2 className="state-title">No pudimos traer los datos</h2>
      <p className="state-text">
        Pasó algo de nuestro lado, no del tuyo. Probá de nuevo en un momento.
      </p>
      <p className="state-detail">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-dark" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card state-card state-empty">
      <span className="state-mark state-mark-ok" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <h2 className="state-title">{title}</h2>
      {children && <p className="state-text">{children}</p>}
    </div>
  );
}
