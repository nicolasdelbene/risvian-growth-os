# StrictMode corre dos veces los efectos: un código de un solo uso se canjea con un guardia en `useRef`

En `npm run dev`, React 18 con `StrictMode` monta, desmonta y vuelve a montar: el efecto que canjea el `?code=` del enlace corre dos veces. El primero consume el código y el verificador; el segundo encuentra el verificador borrado y pisa la vista con "El enlace venció". El build de producción no lo hace, así que los tests con `renderToString` (que no corren efectos) no lo ven.

Arreglo en `web/src/App.tsx`: `const started = useRef(false)`; el efecto sale si ya arrancó y no cancela el `setView` del primer pedido. Vale para cualquier efecto que consuma algo que sirve una vez (códigos, nonces, invitaciones).

Se ve solo probando el flujo en el navegador con `vite` en modo desarrollo.
