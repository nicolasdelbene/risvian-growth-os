# risvian-growth-os — Decisiones

> Append-only: acá no se corrige nada. Cuatro campos por decisión — el formato está en
> `CLAUDE.md`.
>
> Nace sin entradas.

## 2026-12-08 · [datos] Un pedido de Tiendanube es `paid` solo si `payment_status` es `paid` y no está cancelado

**Qué se decide**: `status: "cancelled"` o `payment_status: "voided"` da `cancelled`; `payment_status: "paid"` da `paid`; cualquier otro estado da `pending`.
**Por qué**: la spec exige que los estados no cobrados no cuenten como `paid` y no fija el mapeo; este es el más conservador, así las ventas nunca se inflan.
**La invalidaría**: que la API de Tiendanube cobre un pedido con un `payment_status` distinto de `paid`.

## 2026-12-08 · [panel] Los estados de alerta y severidad se distinguen por forma y contraste, no por color nuevo

**Qué se decide**: severidad alta = chip tinta con texto papel; media = chip señal con texto tinta; baja = chip con borde. Variación a favor = señal; en contra = borde tinta con flecha. No se agrega ningún color fuera de `docs/design-system.md`.
**Por qué**: el design system declara abierto el color de estados (éxito, alerta, error) y la spec prohíbe hexadecimales fuera de los tokens; la señal como fondo con texto tinta y el contraste tinta/papel alcanzan, y cada estado además lleva texto o flecha, nunca solo color.
**La invalidaría**: que el design system defina colores de estado.

## 2026-12-08 · [evals] `S001-C1` corre solo los tests de `src/`

**Qué se decide**: `evals/run.sh` invoca `node --test 'src/**/*.test.ts'` en vez de `node --test` a secas.
**Por qué**: `node --test` sin argumentos recorre todo el árbol, incluidos los tests de `web/` (vitest) y su `node_modules`, y los da por fallidos; los tests de `web/` corren en `S003-C3`.
**La invalidaría**: que los tests del núcleo salgan de `src/`.

## 2026-12-08 · [panel] Las rutas del panel v2 viven en el hash y la de entrada es la Prioridad de la semana

**Qué se decide**: `#/prioridad` (entrada y destino de cualquier ruta desconocida), `#/resumen`, `#/informes`, `#/alertas`, `#/historial`, `#/bandeja`, `#/agentes`, `#/agentes/<id>`, `#/modulos/<id>`. Parser único en `web/src/lib/routes.ts`.
**Por qué**: la spec 008 deja las rutas abiertas; el panel no tiene backend ni router, el hash ya era el mecanismo de 003 y funciona en cualquier hosting estático. La Prioridad es la pantalla que la referencia visual pone primero.
**La invalidaría**: que el panel pase a tener servidor con rutas reales o enlaces compartibles con estado del período.

## 2026-12-08 · [panel] "Esta semana" son los últimos 7 días y "Este mes" los últimos 30, ambos hasta hoy

**Qué se decide**: semana = 2–8 dic, mes = 9 nov–8 dic, "Elegir período" acepta cualquier rango dentro de los últimos 90 días. El período por defecto es "Esta semana". El rango exacto se muestra siempre al lado del filtro.
**Por qué**: la semana calendario (lunes a hoy) deja días sueltos a principio de semana y no se puede comparar contra el período anterior de igual largo; ventanas móviles sí. Mostrar el rango evita que la etiqueta engañe.
**La invalidaría**: que la persona pida semanas y meses calendario.

## 2026-12-08 · [panel] El fixture hace de API: calcula por rango en `web/src/data/series.ts` y las pantallas solo formatean

**Qué se decide**: `buildDashboard(range)` arma un `DashboardData` completo desde una serie sintética determinista de 180 días (KPIs con variación contra la ventana anterior, tendencia diaria, campañas, embudo). Ningún archivo de `screens/` ni `components/` importa `series.ts`; solo escalan valores para dibujar (sparkline, barras).
**Por qué**: la spec 008 exige un selector de período funcional y que el front no calcule; con números fijos por período el filtro no cubriría "Elegir período". El fixture ocupa el lugar de la API, que es donde ese cálculo vivirá.
**La invalidaría**: que la API real devuelva agregados por período fijos en lugar de por rango.

## 2026-12-08 · [panel] La evidencia es un dato con etiqueta, valor, unidad, fuente y ventana, y coincide con las tablas del fixture

**Qué se decide**: `Evidence = { label, value, unit, currency?, source: tiendanube|meta, window }`. Recomendaciones, acciones, prioridad e informes usan ese tipo. Un test (`S008-C4`) ata la evidencia de la prioridad y de la tienda a la tabla de campañas y al embudo de la misma ventana.
**Por qué**: la spec pide que "toda recomendación lleva su dato" sin fijar estructura; fuente y ventana hacen el dato verificable. La primera versión tenía evidencia que contradecía el embudo; el test impide que vuelva a pasar.
**La invalidaría**: que una recomendación necesite evidencia no numérica (una captura, un texto citado).

## 2026-12-08 · [panel] Las decisiones de la bandeja viven en memoria y el botón "Aprobar" del encabezado lleva a la bandeja

**Qué se decide**: aprobar o rechazar solo aplica sobre acciones `propuesto`, queda en el estado de `App` (se pierde al recargar), se puede deshacer, y se superpone a los datos con `applyDecisions`. El "Aprobar" del encabezado navega a la bandeja con el número de pendientes; nunca aprueba directo.
**Por qué**: la spec prohíbe efectos externos y pide que se vea en la cola de Prioridad. Aprobar desde el encabezado sin ver la evidencia contradice "toda recomendación lleva su dato".
**La invalidaría**: que exista backend para persistir decisiones, o que la persona pida aprobación en un clic desde la Prioridad.

## 2026-12-08 · [panel] Los módulos no activos van agrupados bajo "Próximamente" y su pantalla no muestra ningún número

**Qué se decide**: el menú muestra "Módulos" con los activos y debajo un grupo "Próximamente" con los 6 restantes (cada enlace lleva además el texto accesible "Próximamente"). La pantalla de un módulo no disponible dice qué va a hacer, qué datos necesita y qué agentes trabajarán ahí; sin métricas, tablas ni importes. El Creativo muestra lo mismo: "Después del curso", sin números.
**Por qué**: un rótulo "Próximamente" en cada fila no entra en 264 px junto a nombres como "Customer Lifecycle"; el grupo lo comunica una vez. La spec prohíbe datos inventados que parezcan reales.
**La invalidaría**: que se sumen tantos módulos activos que el grupo deje de tener sentido.

## 2026-12-08 · [capacidades] La spec 008 agrega `brand-dashboard` con ADDED y copia sin cambios los requisitos de 003

**Qué se decide**: el bloque `brand-dashboard · ADDED` trae `Purpose:`, los 6 requisitos de 003 textuales y los 8 de 008.
**Por qué**: `capabilities/brand-dashboard.md` no existe y `merge-if-green.sh` aplica solo la última spec declarada de la rama (008), así que sin la copia los requisitos de 003 se perderían. Si 003 se mergea antes, el aplicador saltea los idénticos (regla 4). Probado en las dos órdenes.
**La invalidaría**: que el merge aplique todas las specs declaradas de una rama.

## 2026-12-08 · [panel] Las capturas salen de `web/scripts/capture.mjs` con el Chrome del sistema y registran el ancho real en `overflow.json`

**Qué se decide**: el script maneja Chrome headless por CDP (sin dependencias), con movimiento reducido, estira la ventana al alto de la página y escribe `docs/screens/<pantalla>-<ancho>.png` más `docs/screens/overflow.json` con el `scrollWidth` de cada una. `S008-C8` exige que ninguno supere su ventana.
**Por qué**: el repo no tiene Playwright y un eval no puede abrir un navegador; el JSON deja la medición de desborde verificable sin repetirla. Las fuentes se cargan de Google Fonts como en 003.
**La invalidaría**: que se agregue Playwright al repo.

## 2026-12-08 · [panel] Bajo 1024 px la barra lateral pasa a menú desplegable

**Qué se decide**: bajo 1024 px la barra lateral se oculta y se abre con el botón de menú (se cierra con Escape, el fondo o al navegar). Bajo 640 px la ruta del encabezado muestra solo la sección y se oculta "Ver informe".
**Por qué**: con 15 entradas el menú horizontal de 003 no entra a 375 px sin desborde.
**La invalidaría**: que el menú vuelva a tener pocas entradas.

## 2026-12-08 · [datos] El gasto sintético de la alerta al-104 pasa de 48.200 a 48.100

**Qué se decide**: la alerta de Remarketing carrito · verano y su aviso dicen 48.100, el gasto que da la serie para el 5–8 dic.
**Por qué**: la misma campaña aparece en la prioridad y en la tabla de campañas; los tres números tienen que coincidir. Es dato sintético.
**La invalidaría**: que las alertas pasen a salir de la misma serie por código.
