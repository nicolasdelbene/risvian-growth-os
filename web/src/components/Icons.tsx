import type { ReactNode } from "react";

// Íconos de trazo, 24x24, heredan el color del texto.
const PATHS = {
  prioridad: <path d="M5 21V4m0 0h11l-2 4 2 4H5" />,
  resumen: <path d="M4 13h6V4H4v9zm10 7h6V4h-6v16zM4 20h6v-4H4v4z" />,
  informes: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4" />,
  alertas: <path d="M12 3l9.5 17h-19L12 3zm0 6v5m0 3v.01" />,
  historial: <path d="M12 7v5l3.5 2M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8" />,
  agentes: (
    <>
      <rect x="5" y="8" width="14" height="11" rx="3" />
      <path d="M12 8V5m-3 8h.01M15 13h.01M9.5 16h5" />
    </>
  ),
  bandeja: <path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 2.5h5L16 13h5" />,
  "social-growth": <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  "paid-growth": (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r=".5" />
    </>
  ),
  "store-conversion": <path d="M4 5h16l-6 7v6l-4 2v-8z" />,
  "seo-discovery": (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  "customer-lifecycle": <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4" />,
  merchandising: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  retention: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  "profit-intelligence": <path d="M4 17l5-5 4 3 7-8m0 0h-5m5 0v5" />,
  buscar: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4-4" />
    </>
  ),
  calendario: <path d="M5 6h14v14H5zM5 10h14M9 4v4M15 4v4" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  cerrar: <path d="M6 6l12 12M18 6L6 18" />,
  panel: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M9.5 4.5v15" />
    </>
  ),
  flecha: <path d="M5 12h14m-5-5l5 5-5 5" />,
  chevron: <path d="M7 10l5 5 5-5" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M7 7l10 10M17 7L7 17" />,
  candado: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  escudo: <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
