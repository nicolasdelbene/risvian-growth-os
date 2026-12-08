---
date: 2026-11-26
title: Handoff del design system de Risvian v1.0
key: Todo lo que hace falta para construir con la identidad de Risvian: logo, tokens, componentes y favicon, con su estado y lo que queda abierto.
---

# Handoff · design system de Risvian v1.1

Fuente viva: [Risvian — Design system y landing](https://claude.ai/artifact/Fv3hrwGRScG5xpGbJhYTuL), tablero "Design system" (secciones 01 a 07). Copia local de ese tablero: `brand/design-system.dc.html`. Secciones 08 y 09 (v1.1): lo que la landing ya usaba y el sistema no tenía. Decisión de origen: `decisions/2026-11-24-logo-risvian.md`.

## Qué se entrega

| Qué | Dónde |
|---|---|
| Logo (isotipo, wordmark, lockup; claro, oscuro, transparente) | `brand/logo/*.svg` |
| Favicon principal y oscuro (SVG) | `brand/favicon/favicon.svg`, `favicon-oscuro.svg` |
| PNG 16, 32, 180 (apple-touch) y 512 | `brand/favicon/` |
| Tokens y reglas | este documento |

## Tokens

```css
:root {
  /* color */
  --tinta: #0A0A0A;    --papel: #FFFFFF;   --niebla: #F5F5F2;
  --linea: #E3E3DE;    --humo: #5A5A55;    --grafito: #181817;
  --ceniza: #B9B9B2;   --senal: #D3F263;
  /* v1.1, de la landing */
  --lienzo: #F5F5F5;   --gris-medio: #8A8A8A;  /* gris medio: solo decorativo, 3,4:1 */
  --tinta-calida: #17120F; --tinta-calida-texto: #E9E1DB; --tinta-calida-rotulo: #8C8179;
  --lavanda: #CBB8FF;  /* solo como resplandor difuminado */

  /* tipografía */
  --font-display: 'Outfit', sans-serif;          /* 600 */
  --font-body: 'Inter', system-ui, sans-serif;   /* 400 / 500 */
  --font-mono: 'JetBrains Mono', monospace;      /* 400 / 500 */

  /* forma */
  --radius-sm: 12px; --radius-card: 20px; --radius-panel: 28px; --radius-pill: 999px;
  --border: 1.5px;
  /* espaciado: base 8 → 8, 16, 24, 32, 48, 64, 96 */
}
```

## Reglas que no se negocian

- **Color:** la señal (`#D3F263`) va como fondo con texto tinta, nunca como texto sobre papel. Humo es el texto secundario sobre claro; ceniza, solo sobre tinta.
- **Logo:** solo negro o blanco, nunca en color. Aire mínimo: la altura de una losa. Sin sombras, degradados ni rotaciones.
- **Tipografía:** en pantalla (landing): H1 hero 34–46 (3,1vw)/1.04 (−4%), H2 32–50 (4,2vw)/1.04 (−3,5%). Display 76/1.02 (−3%) y H2 52 quedan para piezas impresas o de presentación. H3 26, cuerpo 17–21/1.5, etiqueta mono 13 en mayúsculas con 6% de espaciado.
- **Botones y chips** en píldora; tarjetas con radio 20–24 y borde tinta de 1,5 px.
- **Voz:** acciones, no explicaciones · con evidencia · directa, en voseo.

- **Movimiento:** entrada de 1 s, subiendo 26 px con desenfoque, curva (.2, .7, .2, 1). Todo movimiento nuevo respeta `prefers-reduced-motion`. Pulso solo en el botón principal de la landing (uno por pantalla).
- **Layout:** contenedor de 1100 px con aire lateral de 32; losa oscura con radio 44 (28 en celular).
- **No es parte del sistema:** Instrument Serif, que la landing carga pero no usa.

## Componentes definidos

Botones (principal en señal, oscuro, secundario, enlace) · campo en píldora de 56 px · chips (neutro, aprobado, "hacer primero") · tarjeta de contenido · tarjeta de informe (fondo tinta, bloques en grafito, acción prioritaria en señal). Medidas exactas en la sección 05 del tablero. De la landing (sección 09): botón principal en píldora tinta con flecha en círculo, marcador de titular con barrido tinta, y ventana de producto con barra lateral en tinta cálida.

## Favicon

Isotipo solo, centrado al 95% de su tamaño nativo, sobre cuadrado de esquinas redondeadas (22%). Principal: tinta sobre señal (#D3F263). Oscuro: blanco sobre tinta.

```html
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
```

El apple-touch-icon va sin esquinas redondeadas (iOS las aplica).

## Abierto

- ❓ El trazado del isotipo sale de una imagen: un diseñador debería rehacerlo a mano antes de cualquier impresión. Quien lo cierra: Nicolás.
- ❓ No hay `favicon.ico` ni PNG de 192 para manifest web. Cierra quien implemente el sitio.
- ❓ Falta probar el favicon real en pestaña de navegador (16 px): el glifo puede pedir más peso a ese tamaño.
- ❓ Gris medio `#8A8A8A` no pasa contraste para texto chico; la landing lo usa en rótulos de 10–12 px. Decide Nicolás si se oscurece (Humo `#5A5A55` pasa).
- 🔍 Los colores de estado (éxito, alerta, error) no están definidos; el sistema hoy solo tiene la señal. Se decide cuando el producto los pida.
