# web · panel de la marca

Panel tipo dashboard: Resumen, Alertas e Historial. Vite + React + TypeScript. Datos sintéticos desde un fixture; sin backend.

## Correrlo

```
cd web
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc + vite build, salida en dist/
npm run typecheck
npm test           # vitest
```

## Cómo está armado

- `src/data/contract.ts`: el tipo `DashboardData`. Los números llegan calculados; el front solo los formatea.
- `src/data/provider.ts`: `DataProvider.load(brandId, range)`. Hoy `fixtureProvider`; para conectar la API se implementa la misma interfaz.
- `src/styles/tokens.css`: los tokens de `docs/design-system.md`. Es el único archivo con colores hexadecimales.
- Las tipografías (Outfit, Inter, JetBrains Mono) se cargan desde Google Fonts en `index.html`; sin red cae a las fuentes del sistema.
