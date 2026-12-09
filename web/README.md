# web · panel de la marca

Panel tipo dashboard: Prioridad de la semana, módulos, agentes, bandeja de aprobaciones, Resumen, Alertas e Historial. Vite + React + TypeScript. Sin `VITE_API_URL`, datos sintéticos desde un fixture; con `VITE_API_URL`, datos de la marca desde el API (`workers/api/`) con su token de acceso.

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

## Con el API

```
node --experimental-strip-types ../workers/api/scripts/dev-server.ts 8787 http://localhost:5199   # marca sintética en memoria
VITE_API_URL=http://localhost:8787 npx vite --port 5199
```

La entrada es el ingreso por email: con el servidor local, escribí `demo@ejemplo.test` (el único invitado) y abrí el enlace que el servidor imprime en su consola, en el mismo navegador. Cualquier otro email ve el mismo "Revisá tu correo" y no recibe nada. De respaldo, "Entrar con el código" acepta el token `demo-token-sintetico-local-0001` (sintético, solo sirve ahí). Capturas del modo API: `node scripts/capture-api.mjs http://localhost:5199/ ../docs/screens`.

## Capturas

Con `npm run dev -- --port 5188` corriendo:

```
node scripts/capture.mjs http://localhost:5188/ ../docs/screens
```

Usa el Chrome del sistema (`CHROME=/ruta` para otro). Escribe las capturas a 1280 y 375 px y `overflow.json` con el ancho real de cada pantalla.
