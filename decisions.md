# risvian-growth-os — Decisiones

> Append-only: acá no se corrige nada. Cuatro campos por decisión — el formato está en
> `CLAUDE.md`.
>
> Nace sin entradas.

## 2026-12-08 · [datos] Un pedido de Tiendanube es `paid` solo si `payment_status` es `paid` y no está cancelado

**Qué se decide**: `status: "cancelled"` o `payment_status: "voided"` da `cancelled`; `payment_status: "paid"` da `paid`; cualquier otro estado da `pending`.
**Por qué**: la spec exige que los estados no cobrados no cuenten como `paid` y no fija el mapeo; este es el más conservador, así las ventas nunca se inflan.
**La invalidaría**: que la API de Tiendanube cobre un pedido con un `payment_status` distinto de `paid`.

## 2026-12-08 · [envío] El store de enviados guarda el hash del texto, no el texto

**Qué se decide**: `fileStore` escribe en `data/sent.json` `{ "<día>": ["<sha256 del texto>"] }` y descarta los días anteriores.
**Por qué**: la spec exige idempotencia por texto y día sin fijar el formato; el hash evita guardar contenido de la marca en disco y el archivo no crece.
**La invalidaría**: necesitar auditar qué texto se envió cada día antes de que exista la base de datos.

## 2026-12-08 · [envío] La lógica de la corrida diaria vive en `src/delivery/daily.ts` y `scripts/run-daily.ts` solo la cablea

**Qué se decide**: `runDaily` recibe `fetch`, el cargador de datos, el store y el log por parámetro; el script le pasa los reales.
**Por qué**: el criterio "sin `--send` no llama a ningún canal" solo se puede probar sin red si la corrida es inyectable; el script no lo permite.
**La invalidaría**: que la corrida pase a un runtime que no sea un script de Node.

## 2026-12-08 · [informe] Los números del informe se escriben en formato es-AR fijo, hecho a mano

**Qué se decide**: plata `$ 125.430` sin centavos; eficiencia con dos decimales y coma (`3,81`); variaciones enteras con signo (`-42%`, `+18%`, `0%`); fechas `23/11`; lo que no se puede calcular dice `sin dato`. El formato vive en `src/report/facts.ts`, sin `Intl`.
**Por qué**: la spec pide verificar los números "con formato local" sin fijar el formato; uno solo y determinístico hace que la verificación compare texto exacto, y escribirlo a mano evita que los datos de ICU de cada runtime cambien separadores (por ejemplo, `1234` sin punto).
**La invalidaría**: una marca fuera de Argentina, o que la dueña lea mejor los montos con centavos.

## 2026-12-08 · [informe] La semana previa es el rango de igual largo inmediatamente anterior

**Qué se decide**: `previousRange({from, to})` es la misma cantidad de días que termina el día antes de `from`; el script usa los últimos 7 días completos (`hoy-7` a `hoy-1`).
**Por qué**: la spec pide "variación contra la semana previa" sin definirla; el rango contiguo de igual largo compara lo mismo y no depende de en qué día de la semana corre.
**La invalidaría**: querer semanas calendario (lunes a domingo) para alinear con cómo la marca piensa sus ventas.

## 2026-12-08 · [informe] Caída fuerte es una baja de ventas cobradas de 30% o más

**Qué se decide**: `strongDrop` es `true` cuando la variación de ventas cobradas contra la semana previa es menor o igual a `STRONG_DROP_PCT = -30`; sin ventas la semana previa es `false`.
**Por qué**: la spec nombra el caso "caída fuerte" sin umbral; 30% es una caída que en una marca chica no explica el ruido semanal normal y ya justifica revisar tienda y pagos antes que anuncios.
**La invalidaría**: que la persona, con semanas reales, vea alarmas de más o de menos con ese umbral.

## 2026-12-08 · [informe] Mejor campaña es la de menor costo por compra; peor solo existe con dos o más campañas

**Qué se decide**: entre campañas con gasto, la mejor es la de menor costo por compra entre las que compraron (empate: más compras); la peor, con dos o más campañas, es la de más gasto sin compras o, si todas compraron, la de mayor costo por compra; nunca la misma que la mejor.
**Por qué**: la spec pide mejor y peor campaña sin criterio; el costo por compra es la métrica que la dueña ya usa en la alerta diaria, y con una sola campaña llamarla "peor" no dice nada.
**La invalidaría**: que el valor de cada compra varíe tanto entre campañas que importe más el retorno que el costo por compra.

## 2026-12-08 · [informe] La verificación compara números escritos y además exige 180 palabras y una sola acción final

**Qué se decide**: `verify` extrae cada número del texto (`\d+([.,]\d+)*`, sin signo, `$` ni `%`) y lo exige textual entre los números de los hechos formateados, incluidos fechas y nombres de campañas; además rechaza más de 180 palabras y un texto cuya última línea no sea la única que empieza con `Acción prioritaria:`.
**Por qué**: la spec pide fallar ante un número que no esté en los hechos y fija la voz (180 palabras, una sola acción final) sin decir quién la controla; chequear la forma en el mismo paso hace que un texto de la IA que la rompa caiga en el reintento o en la plantilla igual que un número inventado.
**La invalidaría**: que la IA escriba números con palabras ("el doble") para esquivar el chequeo, o que el rechazo por forma dispare la plantilla en la mayoría de las semanas reales.

## 2026-12-08 · [informe] La IA recibe los hechos ya formateados, la voz como system y el motivo del rechazo en el reintento

**Qué se decide**: `system` lleva la voz y las reglas fijas; el mensaje lleva solo `formatFacts(...)` como JSON. El reintento agrega la lista de problemas del primer intento. Si la IA lanza error, cuenta como intento fallido y termina en la plantilla.
**Por qué**: darle los números ya escritos como se van a verificar es lo que hace posible que los copie exactos; decirle qué número se rechazó hace útil el único reintento; un error de la API no debe dejar a la dueña sin informe.
**La invalidaría**: que un modelo con salida estructurada haga más confiable pedir el texto con huecos y rellenarlos por código.

## 2026-12-08 · [informe] El cliente Claude no tiene modelo por defecto y sus errores no repiten nada de la respuesta

**Qué se decide**: `claudeClient` exige `LLM_MODEL` y `ANTHROPIC_API_KEY` y falla nombrando la variable; `max_tokens` por defecto 1024 (`LLM_MAX_TOKENS` lo cambia); `anthropic-version: 2023-06-01`; los errores son `LLM: no se pudo conectar`, `LLM: la API respondió <estado>` o `LLM: respuesta sin texto`.
**Por qué**: la spec prohíbe escribir nombres de modelo fuera de la configuración y exige no filtrar la clave; un error que solo dice el estado HTTP no puede filtrar lo que la API devuelva en el cuerpo.
**La invalidaría**: necesitar el motivo del error de la API para diagnosticar fallas reales.

## 2026-12-08 · [persistencia] Las claves naturales de las tablas son (brand_id, id) y (brand_id, date, campaign_id); las alertas y corridas traen su id

**Qué se decide**: `orders`, `alerts` y `sync_runs` usan `(brand_id, id)` con `id` text; `ad_days` usa `(brand_id, date, campaign_id)`. El `upsert` de PostgREST usa esas columnas en `on_conflict`.
**Por qué**: la spec exige upsert por clave natural sin fijarla; el id de Tiendanube es único solo dentro de una tienda, así que `brand_id` va en la clave. Alertas y corridas reciben el id de quien las crea (la corrida usa su hora de inicio), así reintentar no duplica.
**La invalidaría**: que dos marcas compartan una misma tienda de Tiendanube o que haya que guardar varias alertas del mismo tipo el mismo instante.

## 2026-12-08 · [persistencia] `syncBrand` tolera cada conector por separado y guarda solo el nombre de la fuente que falló

**Qué se decide**: si falla un conector, el otro igual se guarda, la corrida queda `error` con `falló la lectura de <fuente>` y `syncBrand` no lanza. `Repository` suma `listSyncRuns` a los siete métodos de la spec.
**Por qué**: el criterio pide registrar la corrida también ante falla; el mensaje original de un fetch puede arrastrar URLs o tokens, y `listSyncRuns` es lo único que permite probar la corrida sin tocar la base.
**La invalidaría**: necesitar el detalle técnico del fallo en la base, lo que exigiría un campo aparte con sanitizado.

## 2026-12-08 · [persistencia] `db/schema.sql` se elimina y S001-C9 pasa a leer la migración

**Qué se decide**: el chequeo S001-C9 apunta a `db/migrations/0001_init.sql`; sigue exigiendo las cuatro tablas originales con `brand_id` y RLS.
**Por qué**: la spec 005 manda reemplazar y eliminar `db/schema.sql`; sin cambiar la ruta, el eval existente fallaría por un archivo que ya no debe existir.
**La invalidaría**: volver a tener un borrador de esquema fuera de las migraciones.

## 2026-12-08 · [meta] El `state` de OAuth es `<payload>.<HMAC-SHA256>` con marca, nonce y vencimiento de 10 minutos

**Qué se decide**: `signState` firma un payload JSON `{b, e, n}` en base64url con HMAC-SHA256; `verifyState` devuelve la marca o `null`, y `brand` debe cumplir `^[a-z0-9_-]{1,64}$`.
**Por qué**: la spec exige un `state` firmado y vencible sin fijar el formato; sin estado en servidor el Worker no necesita almacenamiento para validarlo y la marca viaja protegida.
**La invalidaría**: necesitar que el `state` sea de un solo uso (requeriría almacenamiento de nonces).

## 2026-12-08 · [meta] La renovación vuelve a llamar a `fb_exchange_token` con el token largo vigente

**Qué se decide**: `refreshIfDue` extiende con el mismo canje que usa el callback, sobre el token ya largo; si falla, marca `needsReconnect`.
**Por qué**: la spec exige renovar sin fijar el mecanismo y las fuentes de Meta no confirman que esto alargue un token ya largo (queda abierto en `docs/research/2026-12-08-meta-oauth.md`).
**La invalidaría**: una prueba real donde Meta devuelva el mismo vencimiento.

## 2026-12-08 · [seguridad] La firma de los webhooks de Tiendanube se trata como HMAC-SHA256 hexadecimal sobre el cuerpo crudo

**Qué se decide**: `verifyHmac` compara el header `x-linkedstore-hmac-sha256` como digest hexadecimal de 64 caracteres y rechaza cualquier otro formato.
**Por qué**: la documentación pública declara algoritmo, header y cuerpo crudo, pero no la codificación; el ejemplo en PHP produce hexadecimal. Queda anotado como abierto en `docs/research/2026-12-08-tiendanube-webhooks-y-firma.md`.
**La invalidaría**: que un webhook real de Tiendanube llegue con la firma en base64 u otra codificación.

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

## 2026-12-08 · [proceso-diario] `brands.notify` guarda solo destinos; las claves de los canales son del Worker

**Qué se decide**: `brands.notify = {"telegram": {"chatId": "..."}, "email": {"to": "..."}}`, cada canal opcional, Telegram primero. `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY` y `EMAIL_FROM` son secretos o variables del Worker, compartidos por todas las marcas.
**Por qué**: el bot y la cuenta de Resend son de la agencia; lo que cambia por marca es a quién se avisa. Guardar claves en una columna `jsonb` legible por el rol de la marca las expondría.
**La invalidaría**: que una marca necesite su propio bot o su propio remitente.

## 2026-12-08 · [proceso-diario] Error de autorización es un `HttpError` 401 o 403 de un conector

**Qué se decide**: `fetchOrders` y `fetchAdDays` lanzan `HttpError` con el estado HTTP (`src/connectors/http.ts`); `isAuthError` es verdadero solo con 401 o 403. Un 400 de Meta con código 190 (token vencido) no se clasifica: queda como falla común.
**Por qué**: la spec nombra 401/403. Leer el cuerpo de Meta para el código 190 agrega parseo de errores sin evidencia real de qué devuelve hoy. ❓ Cierra la persona con un token vencido real.
**La invalidaría**: una prueba real donde Meta devuelve 400/190 para un token vencido.

## 2026-12-08 · [proceso-diario] Un aviso de reconexión por marca y día, con texto fijo que nombra las fuentes

**Qué se decide**: texto `Risvian: no pude leer los datos de <Meta|Tiendanube|Tiendanube y Meta> de <nombre>: el permiso venció o fue revocado.` + `Volvé a conectar la cuenta para que el aviso diario siga llegando.` Se entrega con `deliver` y `sent_alerts`, así el mismo texto sale una vez por día. Una lectura buena vuelve la credencial a `ok`.
**Por qué**: el texto estable reutiliza la idempotencia de la spec 002 sin estado nuevo. No lleva token, cuenta ni destino.
**La invalidaría**: que el aviso deba llevar un enlace de reconexión, que hoy no existe.

## 2026-12-08 · [entrega] `SentStore` acepta métodos asíncronos y el registro del envío va fuera del respaldo

**Qué se decide**: `has` y `add` devuelven valor o promesa; `deliver` los espera. Si `add` falla después de enviar, el error sube y no se prueba el canal siguiente.
**Por qué**: `sent_alerts` vive en la base y no se puede leer en forma síncrona. Con `add` dentro del `try`, una base caída habría reenviado el aviso por email.
**La invalidaría**: que el estado de enviados vuelva a ser solo local.

## 2026-12-08 · [proceso-diario] Las lecturas que cruzan marcas viven en `BrandDirectory`, no en `Repository`

**Qué se decide**: `listActiveBrands`, `listCredentials` y `setCredentialStatus` están en `workers/daily/src/directory.ts`. `Repository` no cambia. `loadBrandCredentials(client, key, brandId)` lleva la marca como tercer argumento.
**Por qué**: `Repository` tiene la regla "todo método lleva brandId"; listar marcas la rompe. Cargar por marca deja aislada la falla de descifrado de una marca.
**La invalidaría**: que el panel necesite listar marcas con el rol de una marca.

## 2026-12-08 · [proceso-diario] La detección corre solo con Meta leído en esa corrida y sobre días completos

**Qué se decide**: si la lectura de Meta falla, no se detecta ni se avisa. Con lectura buena, `detect` recibe los `ad_days` guardados con fecha anterior a hoy (UTC). La alerta se guarda con id `spend-without-purchases:<día>`. Credenciales faltantes o que no se descifran dejan `sync_runs` en `error` sin aviso.
**Por qué**: con datos viejos el mismo aviso se repetiría cada día; el día en curso tiene gasto parcial y compras sin atribuir, igual que en `scripts/run-daily.ts`. Una fila por tipo y día no duplica en la segunda corrida. `sync_runs` sí suma una fila por corrida: es el registro de corridas.
**La invalidaría**: que se sumen alertas que dependan de Tiendanube.

## 2026-12-08 · [datos] `brands.active` nace en `false` y las credenciales usan su propia clave `CRED_ENC_KEY`

**Qué se decide**: la migración 0002 agrega `active boolean not null default false` y `notify jsonb not null default '{}'`. El cifrado es AES-256-GCM, `base64(iv || cifrado)` como en `workers/tiendanube`, con `CRED_ENC_KEY`.
**Por qué**: una marca no entra al proceso diario hasta que la persona la activa con sus destinos cargados. La spec nombra `CRED_ENC_KEY`; unificarla con `TOKEN_ENC_KEY` (004) y `TOKEN_KEY` (007) queda abierto. ❓ Cierra la persona.
**La invalidaría**: que se unifique el almacenamiento de tokens de 004 y 007 en `brand_credentials`.

## 2026-12-08 · [contrato] Lo que no sale de datos reales lleva `source: "example"` por ítem y el panel pone una nota "Ejemplo" por pantalla

**Qué se decide**: `ModuleInfo`, `AgentInfo`, `ActionItem`, `WeeklyPriority`, `ReportItem`, `paidGrowth` y `storeConversion` aceptan `source?: "example"`; KPIs, serie, alertas y avisos no lo llevan nunca. El Worker lo agrega; el fixture local no. Cada pantalla con algo marcado muestra arriba una nota con el chip "Ejemplo" (`ExampleNote`); en la Prioridad la nota queda sobre la prioridad y la cola, no sobre los indicadores reales.
**Por qué**: un campo opcional no rompe las pantallas ni los tests de 008 y deja que cada ítem diga lo suyo cuando algunos pasen a ser reales; un chip por tarjeta repetía el rótulo decenas de veces en la Bandeja. El fixture sin marcas conserva las capturas de 008.
**La invalidaría**: que una pantalla mezcle ítems reales y de ejemplo en la misma lista: ahí el rótulo tiene que ir por ítem.

## 2026-12-08 · [panel] El acceso es pegar el token de la marca; vive en `sessionStorage` y un 401 lo borra y vuelve a la pantalla de acceso

**Qué se decide**: con `VITE_API_URL` y sin token, el panel muestra la pantalla de acceso (campo de contraseña, "Entrar"). Errores: campo vacío ("Pegá el código…") y rechazado ("Ese código no funciona…"), este después de un 401 del API. Una falla de red o un 5xx se muestran en la pantalla con el estado de error y "Reintentar", sin borrar el token. El `brandId` del panel no viaja: la marca sale del token. No hay botón de salir: el token muere al cerrar la pestaña.
**Por qué**: la spec pide una pantalla mínima; validar el token con el mismo pedido de datos evita un endpoint más. `sessionStorage` acota la exposición a una pestaña.
**La invalidaría**: el login por email o varios usuarios por marca (fuera de alcance de 010).

## 2026-12-08 · [api] Las alertas reales salen de `detect` evaluado día por día y agrupado en episodios

**Qué se decide**: para cada día del rango con datos de anuncios se corre `detect` sobre los 7 días que terminan ahí, con la regla del proceso diario (`minSpend: 10`, `windowDays: 7`, copiada de `src/delivery/daily.ts`). Los días seguidos en que una campaña dispara son un episodio: `date` es el primero; `status` es `activa` si dispara el último día con datos del rango y si no `resuelta`; nunca `ignorada`. `days` es la racha de días con gasto y sin compras hasta el último día del episodio. `severity` sale de la parte del gasto de la ventana que se llevó la campaña: 25 % o más `alta`, 10 % o más `media`, menos `baja`. `action` es un texto fijo por severidad.
**Por qué**: la tabla `alerts` guarda solo el texto del aviso, sin campaña, gasto ni días; recalcular con la regla del núcleo da los campos del contrato sin parsear texto. Como la regla exige 7 días sin compras, la racha no distingue gravedad; la parte del gasto sí.
**La invalidaría**: que el proceso diario (spec 009) guarde las alertas con sus campos; entonces se leen de la base. También que la regla del núcleo cambie de ventana: la copia de `ALERT_RULE` tiene que seguirla.

## 2026-12-08 · [api] Los avisos del historial salen de la tabla `alerts`, en hora de Argentina y sin canal

**Qué se decide**: cada fila de `alerts` es un aviso: título la primera línea del texto, resumen el resto, hora `created_at` en UTC−3. `NoticeItem.channel` pasa a opcional (y admite `telegram`); el Worker no lo manda porque la base no lo registra y el panel no muestra chip de canal.
**Por qué**: inventar el canal sería un dato falso presentado como real. Argentina no tiene horario de verano.
**La invalidaría**: que la base registre el canal de cada envío (spec 009 con `sent_alerts`).

## 2026-12-08 · [contrato] `KpiCard.value` y `deltaPct` aceptan `null`

**Qué se decide**: un divisor cero da `null` en el valor (eficiencia, costo por compra) o en la variación (período anterior en cero o vacío). El panel muestra "—" y "Sin período anterior para comparar".
**Por qué**: la spec pide `null` ante divisor cero; un 0 o un 100 % serían números falsos.
**La invalidaría**: nada previsible.

## 2026-12-08 · [api] El Worker lee la base con su propio `ApiRepository`, sin ampliar `Repository`

**Qué se decide**: `workers/api/src/repo.ts` define `ApiRepository` (tres listados del núcleo más `getBrand`) y un `AccessStore` aparte para `brand_access`, con implementación en memoria y por PostgREST. `src/repo/repository.ts` no cambia.
**Por qué**: la spec 009 amplía `Repository` en paralelo; tocarlo acá garantizaba un conflicto. Separar el acceso del repositorio de datos deja probar que un 401 no lee datos.
**La invalidaría**: que 009 se mergee con un `getBrand` o equivalente: entonces `ApiRepository` pasa a ser un `Pick` de `Repository`.

## 2026-12-08 · [evals] `S008-C5` admite red solo en `web/src/data/apiProvider.ts`

**Qué se decide**: el chequeo de "sin llamadas de red en `web/src`" excluye ese único archivo; el requisito de `brand-dashboard` se modifica con el mismo texto.
**Por qué**: la spec 010 pide un proveedor que llame al API desde el front; el resto del panel sigue sin red y el test de la bandeja sigue espiando `fetch`.
**Reemplaza a**: la regla de 008 "web/src no hace llamadas de red".
**La invalidaría**: un segundo archivo del front que necesite red.

## 2026-12-08 · [api] Paid Growth y Store Conversion siguen siendo de ejemplo

**Qué se decide**: el Worker devuelve las métricas y tablas de esos dos módulos del fixture, marcadas `source: "example"`.
**Por qué**: `ad_days` no guarda ventas atribuidas por campaña (la eficiencia por campaña no se puede calcular) y no hay visitas ni embudo en la base. La spec solo exige reales KPIs, serie, alertas e historial.
**La invalidaría**: que Meta y Tiendanube sumen esos datos a la base.

## 2026-12-08 · [base] La migración de acceso es la 0003 y no hay 0002 en esta rama

**Qué se decide**: `db/migrations/0003_brand_access.sql`, como dice la spec; la 0002 la escribe la spec 009.
**Por qué**: dos specs en paralelo; numerar por spec evita el choque de nombres.
**La invalidaría**: que 009 no se mergee: entonces habría que renumerar antes de aplicar.

## 2026-12-08 · [auth] El navegador habla solo con el Worker del API; el Worker es quien llama a Supabase Auth

**Qué se decide**: pedir el enlace, canjear la vuelta, renovar y cerrar sesión son `POST /auth/link`, `/auth/session`, `/auth/refresh` y `/auth/logout` del Worker, que llama a `/auth/v1/otp`, `/token?grant_type=pkce|refresh_token` y `/logout?scope=local` con `SUPABASE_PUBLISHABLE_KEY`. El panel solo conoce `VITE_API_URL`: ni la URL del proyecto ni ninguna clave llegan al bundle. El verificador PKCE se genera y queda en el navegador; al Worker viaja solo su SHA-256. Descartado: el panel llamando a Supabase Auth con la clave publicable, porque desde el navegador no se puede decidir `create_user` según la invitación sin revelar si el email existe, y porque la URL del proyecto en el bundle choca con el chequeo `S010-C7` (`[a-z0-9]{20}\.supabase\.co`).
**Por qué**: la regla "solo emails invitados crean usuario, con respuesta neutra" necesita leer `invites` con la clave de servicio, que vive solo en el Worker; centralizar las cuatro llamadas deja un único lugar con red hacia Supabase y tests sin red con un `AuthGateway` falso.
**La invalidaría**: que el panel y el API pasen a compartir dominio y se prefiera una cookie `httpOnly` emitida por el Worker (spec 012), o que Supabase ofrezca un gancho propio para filtrar el `otp` por invitación.

## 2026-12-08 · [auth] Invitar crea el usuario con email confirmado y la fila de `invites`; el primer ingreso la pasa a `brand_members`

**Qué se decide**: `scripts/invite-user.ts <email> <brand_id> [admin|member]` hace `POST /auth/v1/admin/users` con `email_confirm: true` (un 422 es "ya existía") y guarda `invites (email, brand_id, role)` sin duplicar. `/auth/link` solo llama a Supabase si el email tiene alguna invitación, y entonces con `create_user: true`; para el resto no hay ningún pedido. El primer `GET /api/me` con JWT inserta en `brand_members` las invitaciones sin usar de su email y les pone `used_at`. Se recomienda deshabilitar el registro en Supabase Auth: con el usuario creado por la invitación, el ingreso sigue funcionando. Descartados: un disparador SQL sobre `auth.users` (no se prueba sin base) y depender solo de `create_user: true` en el primer ingreso (exige el registro habilitado, y cualquiera con la clave publicable podría crear usuarios llamando a Supabase directo).
**Por qué**: deja el alta en manos de una persona de Risvian y funciona con el registro deshabilitado, que es la única forma de que no exista registro libre del lado de Supabase.
**La invalidaría**: que haga falta invitar desde el panel (fuera de alcance: no hay administración de usuarios) o revocar el acceso: hoy se revoca borrando la fila de `brand_members`; la invitación usada queda y vuelve a permitir pedir enlace, pero sin marcas el panel muestra "Tu email todavía no tiene una marca asignada".

## 2026-12-08 · [panel] La sesión del ingreso por email vive en `localStorage` y vence a los 7 días sin uso, del lado del navegador

**Qué se decide**: `risvian.session` (access token, refresh token, vencimiento, email, último uso), `risvian.pkce` (verificador) y `risvian.brand` (marca elegida) en `localStorage`. Cada carga correcta del panel corre el plazo; al abrir, una sesión con más de 7 días sin uso se borra y se ve "Tu sesión venció". Un 401 del API dispara una sola renovación con el refresh token; si falla, se borra y vuelve al ingreso. "Cerrar sesión" borra las tres claves y pide al Worker revocar el refresh token (`scope=local`), aunque la red falle. El token por marca de 010 sigue en `sessionStorage`. Descartados: `sessionStorage` (el enlace del email suele abrirse en otra pestaña y la sesión no duraría 7 días) y una cookie `httpOnly` del Worker (necesita que panel y API compartan sitio, cosa que decide la spec 012).
**Por qué**: es lo mínimo que cumple "7 días de inactividad" y "cerrar sesión la invalida en el navegador" sin librería y con reloj inyectado. El riesgo aceptado: un XSS en el panel podría leer la sesión; el panel no inserta HTML de terceros.
**La invalidaría**: un XSS posible en el panel, o que se active el vencimiento por inactividad del lado de Supabase (opción de planes pagos): entonces el plazo se configura allá y el del navegador queda como respaldo.

## 2026-12-08 · [panel] El selector de marca aparece solo con más de una marca y la elegida viaja en `&brand=`

**Qué se decide**: tras el ingreso, `GET /api/me` devuelve `{ email, brands: [{ id, name, role }] }`. Con una marca se entra directo; con varias, la pantalla "¿Qué marca querés ver?" (o la guardada si sigue en la lista); sin ninguna, el ingreso con "Tu email todavía no tiene una marca asignada" y la sesión borrada. Cada pedido del panel lleva `&brand=<id>`. En la barra lateral, "Cambiar de marca" (con más de una) y "Cerrar sesión". Un 403 del API vuelve a leer las marcas.
**Por qué**: el caso común es una persona, una marca; no se le muestra un paso que no necesita. `/api/me` es además el momento de pasar las invitaciones a `brand_members`.
**La invalidaría**: personas con muchas marcas (agencias): entonces el selector necesita búsqueda y vivir dentro del panel.

## 2026-12-08 · [api] Pedir el enlace responde siempre 200 con el mismo cuerpo, aunque la base o Supabase fallen

**Qué se decide**: `/auth/link` con email y desafío bien formados responde `200 { ok: true, message: "Si ese email tiene acceso, te llega un enlace para entrar." }` en todos los casos; un error de la base, un 429 de Supabase o su caída se tragan. Solo un pedido mal formado da 400. ❓ Abierto: el tiempo de respuesta sí distingue (sin invitación no hay pedido a Supabase); igualarlo con `waitUntil` o una demora fija lo decide quien despliega (spec 012).
**Por qué**: cualquier diferencia en el estado o el cuerpo revela si el email existe (criterio 4). El costo: un invitado con un límite de envíos alcanzado ve "Revisá tu correo" y no le llega nada; el texto le dice que pida otro.
**La invalidaría**: que haga falta mostrar el límite de envíos; entonces el aviso tiene que darse también a emails no invitados.

## 2026-12-08 · [api] `verifyJwt` acepta solo ES256 y RS256 del JWKS; `resolveBrand` recibe el almacén como primer argumento

**Qué se decide**: el `alg` del encabezado elige solo entre ES256 y RS256; `none`, HS256 y cualquier otro se rechazan. La clave se busca por `kid` (si viene) y familia. Se exige `aud` `authenticated`, `exp` futuro y `sub`. El JWKS se cachea 10 minutos por isolate. `resolveBrand(store, userId, requestedBrand)`: la spec nombra `resolveBrand(userId, requestedBrand)`; el almacén va primero para inyectarlo en los tests. Sin marca pedida y una sola membresía, esa; con varias, 400; ajena o ninguna, 403, siempre antes de leer datos.
**Por qué**: el secreto HS256 compartido es justo lo que la spec prohíbe que circule; Supabase lo marca "no recomendado para producción". Un JWT con forma de JWT nunca cae al camino del token por marca.
**La invalidaría**: que el proyecto firme con el secreto heredado: entonces hay que rotar a una clave asimétrica antes de activar el ingreso (❓ lo confirma la persona).

## 2026-12-08 · [acceso] El token por marca de la spec 010 queda obsoleto y sigue como acceso de respaldo

**Qué se decide**: el API sigue aceptando `Authorization: Bearer <token de marca>` (sin puntos; un valor con forma de JWT va al camino de Supabase). En el panel, la pantalla de entrada es el ingreso por email y el código queda detrás de "Entrar con el código". No se emiten tokens nuevos salvo para emergencias.
**Por qué**: la spec 011 lo pide como respaldo y marcado obsoleto; quitarlo ahora dejaría sin acceso a quien ya lo usa antes de que exista la primera invitación real.
**Reemplaza a**: "[panel] El acceso es pegar el token de la marca; vive en `sessionStorage` y un 401 lo borra y vuelve a la pantalla de acceso" (2026-12-08), en lo que dice de ser la entrada principal.
**La invalidaría**: que todas las marcas entren por email: entonces se borra `brand_access`, `authenticate` y la pantalla de código.

## 2026-12-08 · [evals] `S008-C5` admite red también en `web/src/auth/client.ts`

**Qué se decide**: el chequeo de "sin llamadas de red en `web/src`" excluye `web/src/data/apiProvider.ts` y `web/src/auth/client.ts`; el requisito de `brand-dashboard` se modifica con el mismo texto.
**Por qué**: la spec 011 pide el cliente del ingreso en `web/src/auth/`, y ese cliente habla con el Worker. Esconder la llamada detrás de un `fetch` inyectado desde otro archivo habría pasado el chequeo sin cumplir su intención.
**Reemplaza a**: "[evals] `S008-C5` admite red solo en `web/src/data/apiProvider.ts`" (2026-12-08).
**La invalidaría**: un tercer archivo del front que necesite red.

## 2026-12-08 · [capacidades] La spec 011 también modifica `brand-dashboard`, aunque su sección nombra solo `brand-login` y `brand-api`

**Qué se decide**: el bloque `## Capability changes` de 011 trae, además, `MODIFIED` de dos requisitos de `brand-dashboard`: "Lee el API con el token de la marca o, sin API, el fixture" (ahora la entrada es el ingreso por email) y "La bandeja solo cambia estados locales…" (el segundo archivo con red).
**Por qué**: un requisito dice lo que el código hace hoy; sin esos cambios, `capabilities/brand-dashboard.md` afirmaría que con API y sin token se ve la pantalla del código.
**La invalidaría**: nada previsible.

## 2026-12-08 · [base] `brand_members.role` e `invites.role` admiten `admin` y `member`, sin permisos distintos todavía

**Qué se decide**: la columna existe con `check (role in ('admin', 'member'))` y valor por defecto `member`; el API la devuelve en `/api/me` y no la usa para autorizar.
**Por qué**: la spec pide la columna y deja los roles finos fuera de alcance; dos valores alcanzan para distinguir quién puede invitar cuando exista esa función.
**La invalidaría**: la spec que introduzca permisos por rol.

## 2026-12-08 · [base] La migración de personas e invitaciones es la 0004 y referencia `auth.users`

**Qué se decide**: `db/migrations/0004_brand_members.sql`. `brand_members.user_id` referencia `auth.users(id)` con borrado en cascada; las dos tablas tienen RLS y una política de lectura de las filas propias (`auth.uid()` y el email del JWT), sin políticas de escritura: escribe solo el Worker con la clave de servicio.
**Por qué**: la 0003 es `brand_access`. Las políticas de 0001 leen un claim `brand_id` que los JWT de Supabase Auth no traen; por eso el Worker sigue leyendo los datos con la clave de servicio y la autorización por marca la hace `resolveBrand`.
**La invalidaría**: que el panel lea la base directo con el JWT de la persona: entonces las políticas de 0001 tienen que pasar a `exists (select 1 from brand_members …)`.
