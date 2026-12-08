# web · panel de la marca

Panel tipo dashboard: Prioridad de la semana, módulos, agentes, bandeja de aprobaciones, Resumen, Alertas e Historial. Vite + React + TypeScript. Datos sintéticos desde un fixture; sin backend.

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
- `src/data/series.ts`: la serie sintética y sus agregados por rango. Hace de API; las pantallas nunca lo importan.
- La bandeja no ejecuta nada: las decisiones viven en memoria y se pierden al recargar.

## Capturas

Con `npm run dev -- --port 5188` corriendo:

```
node scripts/capture.mjs http://localhost:5188/ ../docs/screens
```

Usa el Chrome del sistema (`CHROME=/ruta` para otro). Escribe las capturas a 1280 y 375 px y `overflow.json` con el ancho real de cada pantalla.
