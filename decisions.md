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

## 2026-12-08 · [conectores] Un solo módulo de cifrado de credenciales; el descifrado reconoce los dos formatos guardados

**Qué se decide**: `src/crypto/credentials.ts` es la única implementación de AES-256-GCM. Cifra en `base64(iv || cifrado)` por defecto y en `<iv>.<cifrado>` si se pide `"dotted"` (Meta lo pide, para no cambiar lo guardado). Descifra los dos. La clave llega por parámetro; `CRED_ENC_KEY`, `TOKEN_ENC_KEY` y `TOKEN_KEY` siguen separadas.
**Por qué**: tres copias podían divergir; los dos formatos ya existen en datos guardados y cambiarlos exigiría migrar. Unificar las claves queda fuera de alcance y no se toca.
**La invalidaría**: que se unifique el almacenamiento de tokens en `brand_credentials` y se migre a un solo formato.

## 2026-12-08 · [conectores] El 400 con código 190 de Meta es credencial rechazada; `fetchOrders` cubre el día final

**Qué se decide**: `isAuthError` (alias `isAuthRejected`) devuelve verdadero para 401, 403 y 400 con `error.code` 190, con cualquier subcódigo. `fetchOrders` manda `created_at_max` como `<to>T23:59:59` cuando `to` es una fecha sola.
**Por qué**: la documentación de Meta define 190 como token vencido o revocado pero no fija el estado HTTP (abierto en `docs/research/2026-12-08-meta-error-190.md`). Con solo la fecha, el límite era el comienzo del día y se perdían los pedidos del último día.
**La invalidaría**: que Meta devuelva el 190 con un estado distinto de 400, o que Tiendanube interprete `T23:59:59` sin zona de otro modo que el esperado (❓ la zona horaria de la tienda no está verificada).

## 2026-12-08 · [informe-semanal] La clave de la semana es el lunes `YYYY-MM-DD` de la semana lunes a domingo anterior, en UTC

**Qué se decide**: `previousWeek(now)` devuelve `{from: lunes, to: domingo}` de la última semana completa antes del día de `now` (UTC); `reports.week_start` es ese lunes, tipo `date`. Una corrida tardía (martes, reintento manual) informa la misma semana.
**Por qué**: la spec fija lunes a domingo en UTC y la clave `brand_id + week_start`; tomar la semana completa anterior y no "los últimos 7 días" hace que cualquier corrida de esa semana caiga sobre la misma fila. Se descartó guardar el número ISO de semana: un `date` se compara y se lee sin cálculo.
**La invalidaría**: que la semana pase a medirse en la zona horaria de la marca.

## 2026-12-08 · [informe-semanal] `reports.facts` guarda `WeeklyFacts` sin formato

**Qué se decide**: `facts jsonb` es el objeto `weeklyFacts(...)` tal cual (números, `null` donde el divisor es cero, campos en camelCase). El texto formateado no se guarda: sale de `formatFacts(facts)`.
**Por qué**: los números calculados por código son la fuente; el panel (spec 010 en adelante) puede formatearlos con la misma función y verificar el texto contra ellos. Se descartó guardar `FormattedFacts`: son cadenas, no se pueden graficar ni comparar.
**La invalidaría**: que el panel necesite los hechos en otra forma o que `WeeklyFacts` cambie de campos sin migración de datos.

## 2026-12-08 · [informe-semanal] La semana sin ventas ni gasto es una fila `status = 'skipped'` en `reports`

**Qué se decide**: `reports.status` es `generated` o `skipped`. `skipped` (ventas cobradas y gasto en cero) lleva `body`, `source` y `sent_at` nulos y `facts` guardados; un `check` de la tabla lo exige. La fila bloquea la semana: una segunda corrida no regenera ni envía.
**Por qué**: "queda registro skipped" necesita persistir, y la misma fila da la idempotencia sin estado aparte. Se descartó `source = 'skipped'` (mezcla de dónde salió el texto con si lo hay) y se descartó registrarlo solo en el log (se pierde y no frena una segunda corrida).
**La invalidaría**: que una semana vacía deba avisarse a la marca.

## 2026-12-08 · [informe-semanal] El semanal sincroniza la marca antes de calcular y no informa si la sincronización falla

**Qué se decide**: `runWeeklyForAllBrands` corre su propio `syncBrand` por marca; con `sync_runs` en `error` la marca queda `error` en el resultado y el log, sin fila en `reports`. No marca `needs_reconnect` ni manda aviso de reconexión: eso queda en el diario.
**Por qué**: el diario y el semanal disparan a la misma hora del lunes; el domingo recién queda completo en la base cuando termina el diario, y leer la base sin sincronizar compite con él. Informar con datos a medias daría números falsos. Se descartó mover el cron semanal (la spec fija lunes 11:00 UTC) y se descartó informar igual con lo guardado.
**La invalidaría**: que el cron semanal se mueva a una hora posterior al diario; entonces puede leer la base sin sincronizar.

## 2026-12-08 · [informe-semanal] `reports.sent_at` es el estado de enviado del informe; no usa `sent_alerts`

**Qué se decide**: el informe se guarda antes de enviarse; `deliver` recibe un `SentStore` cuyo `add` escribe `sent_at`. Fila con `sent_at`: no se reenvía. Fila sin `sent_at` (todos los canales fallaron): la corrida siguiente de la misma semana reenvía el texto guardado sin regenerarlo.
**Por qué**: la clave de la spec es `brand_id + week_start`, no el hash del texto; un texto de IA distinto en un reintento escaparía a `sent_alerts`. Guardar antes de enviar evita perder un texto ya pagado al modelo.
**La invalidaría**: que se pida reenviar un informe a pedido de la marca.

## 2026-12-08 · [informe-semanal] Sin cliente del modelo se llama a `templateReport` directo; `source` se traduce a `ai`/`template`

**Qué se decide**: sin `ANTHROPIC_API_KEY` o sin `LLM_MODEL` el Worker no arma cliente y guarda `templateReport(weeklyFacts(...))`; con cliente usa `weeklyReport` (spec 006) sin cambios. `weeklyReport` devuelve `ia`/`plantilla`; la tabla guarda `ai`/`template` como nombra la spec.
**Por qué**: es el mismo texto que `weeklyReport` devuelve cuando la IA falla, sin dos intentos simulados ni problemas falsos en el resultado. Se descartó pasar un cliente que siempre falla.
**La invalidaría**: que `weeklyReport` cambie su salida de plantilla.

## 2026-12-08 · [informe-semanal] El cron semanal es `0 11 * * MON` y el despacho exige la expresión exacta

**Qué se decide**: `wrangler.toml` declara `crons = ["0 11 * * *", "0 11 * * MON"]`; `pickJob` compara `event.cron` con esas dos cadenas y cualquier otra no corre nada (una línea de log). El chequeo S009-C9 pasa a exigir que el cron diario esté en el arreglo, no que sea el único.
**Por qué**: en Cloudflare el día 1 es domingo (developers.cloudflare.com/workers/configuration/cron-triggers, leído el 2026-12-08); `MON` no se confunde. `controller.cron` trae la expresión que disparó el evento. S009-C9 exigía un arreglo de un solo elemento y la spec 013 manda agregar el segundo.
**La invalidaría**: que Cloudflare cambie la numeración o el contenido de `controller.cron`.

## 2026-12-08 · [datos] La migración del informe semanal es `0005_reports.sql`, con hueco en 0003

**Qué se decide**: el archivo se llama como lo nombra la spec. 0004 está reservado por la spec 011; 0003 queda sin usar en esta rama.
**Por qué**: la spec y su eval nombran 0005; renumerar abriría un cruce con la spec 011. ❓ Si 0003 nunca llega, lo decide la persona al aplicar.
**La invalidaría**: que se adopte otra convención de numeración de migraciones.

## 2026-12-08 · [despliegue] El panel va como Worker con assets y `api`, `tiendanube` y `meta` comparten `api.risvian.com`

**Qué se decide**: el panel es un Worker con assets estáticos en modo SPA sobre `app.risvian.com`; los otros tres Workers se reparten `api.risvian.com` por ruta; `daily` queda sin ruta.
**Por qué**: una sola herramienta y un solo comando (`wrangler deploy`) para las cinco piezas; las rutas de OAuth y webhooks ya son disjuntas. La documentación consultada no compara Workers con Pages (`docs/research/2026-12-08-cloudflare-workers-assets.md`).
**La invalidaría**: que Cloudflare deje de admitir assets en el plan gratis, o que dos Workers necesiten la misma ruta.

## 2026-12-08 · [despliegue] Las variables no secretas obligatorias se leen del entorno y viajan con `--var`

**Qué se decide**: `SUPABASE_URL`, `META_APP_ID` y `VITE_API_URL` no se escriben en ningún archivo del repo; `scripts/deploy.sh` las exige y las pasa con `--var` (como se desplegó `risvian-daily`).
**Por qué**: el repo es público y el chequeo de la spec 012 prohíbe valores de `.env` versionados.
**La invalidaría**: que el repo pase a ser privado y convenga fijar las URLs en `[vars]`.

## 2026-12-08 · [panel] La barra lateral queda fija y en escritorio la persona la oculta o la muestra; la elección se recuerda

**Qué se decide**: la barra lateral es `position: fixed` (no se mueve con el scroll). En escritorio (más de 1024 px) tiene un botón "Ocultar menú" arriba a la derecha y, oculta, el encabezado muestra "Mostrar menú" en su lugar; el contenido ocupa todo el ancho. La elección se guarda en `localStorage` (`risvian.sidebar`) y sobrevive a recargas; sin almacenamiento disponible queda visible. Bajo 1024 px sigue el menú desplegable de siempre y la preferencia no lo afecta. Oculta del todo, sin riel de íconos. La nota "Datos de ejemplo: nada de lo que ves es real" de la barra solo aparece con el fixture.
**Por qué**: pedido de la persona durante la spec 010 ("el menú de la izquierda debe estar fijo y se debe poder ocultar y desocultar a gusto"). Un riel de íconos agrega un tercer estado que nadie pidió; la nota de ejemplo era falsa con datos reales.
**La invalidaría**: que se pida un estado intermedio (solo íconos) o que la preferencia tenga que viajar entre dispositivos.

## 2026-12-08 · [analista-ads] Los umbrales por defecto de las reglas v1 son 10, 1, 1,5, 2, 25%, 30% y 3

**Qué se decide**: `DEFAULT_THRESHOLDS` en `src/agents/ads-analyst/rules.ts`: `minSpend` 10 · `minSpendCpaMultiple` 1 · `cpaMultiple` 1,5 · `minPurchasesForBest` 2 · `lowSpendSharePct` 25 · `dropPct` 30 · `minPreviousPurchases` 3. Cada uno se cambia por `params.thresholds`.
**Por qué**: 1,5 y 30% los fija la spec. `minSpend` 10 es el mismo mínimo de la alerta diaria (`src/delivery/daily.ts`). Los otros no los fija nadie; se eligieron para que una campaña chica o una semana con pocas compras no dispare una recomendación por ruido. ❓ Calibrarlos con datos reales de Nikita lo cierra la persona.
**La invalidaría**: que la revisión con datos reales muestre recomendaciones que la persona descarta por ruido, o que falten las que esperaba.

## 2026-12-08 · [analista-ads] Gasto sin compras exige llegar al costo de una compra de la cuenta

**Qué se decide**: la regla 1 marca una campaña con 0 compras si su gasto en la ventana es mayor o igual a `max(minSpend, minSpendCpaMultiple × costo por compra de la cuenta)`. Sin compras en la cuenta, el mínimo es solo `minSpend`.
**Por qué**: 10 en pesos no distingue una prueba chica de una fuga; haber gastado lo que cuesta una compra promedio sin vender es la señal que la persona puede leer y no depende de la moneda.
**La invalidaría**: que la persona quiera ver toda campaña sin compras, sin importar cuánto gastó.

## 2026-12-08 · [analista-ads] Gasto bajo es 25% o menos del gasto de la cuenta, y mejor costo por compra exige 2 compras y ganarle a la cuenta

**Qué se decide**: la regla 3 elige, entre las campañas con al menos `minPurchasesForBest` compras, la de menor costo por compra (empate: más compras, luego id). Da hallazgo si ese costo es menor al de la cuenta y su participación en el gasto es `<= lowSpendSharePct`. Las reglas 2 y 3 exigen dos o más campañas con gasto y costo por compra de la cuenta no nulo.
**Por qué**: la spec no define "gasto bajo"; una participación es comparable entre cuentas de cualquier tamaño. Con una sola compra el costo por compra es azar. Con una sola campaña su costo es el de la cuenta y no hay con qué comparar.
**La invalidaría**: que la persona defina "gasto bajo" como un monto o contra el presupuesto diario.

## 2026-12-08 · [analista-ads] La caída de compras usa las compras atribuidas de Meta y suma los pedidos de Tiendanube como contexto

**Qué se decide**: la regla 4 compara compras atribuidas de toda la cuenta contra el período anterior de igual largo (`previousRange`). Hallazgo si el anterior tiene `>= minPreviousPurchases` y la caída es estrictamente mayor a `dropPct`. La evidencia suma pedidos cobrados de Tiendanube en las dos ventanas solo si hay algún pedido en ellas. Sujeto: `account`.
**Por qué**: es el agente de anuncios; sus compras son las de Meta. Los pedidos de la tienda dejan ver si cayó todo o solo lo atribuido. Con 0 pedidos en las dos ventanas lo más probable es que Tiendanube no se haya leído, y un "0" sería falso.
**La invalidaría**: que la persona quiera la caída medida sobre pedidos cobrados de la tienda.

## 2026-12-08 · [analista-ads] La evidencia es `{label, value, unit, source, window}` y el texto puede usar los números de su valor escrito, su etiqueta y su ventana

**Qué se decide**: `value` es el número calculado (plata y costo con 2 decimales, porcentaje con 1, veces con 2). `unit` es el código de moneda, `compras`, `pedidos`, `%` o `x`. `window` es `{from, to}`. La etiqueta nombra la campaña (`Gasto de «X»`). El texto se escribe en formato es-AR (`$ 6.000`, `17%`, `2,40 veces`, `23/11 al 29/11`) y `inventedNumbers` lo compara contra esos mismos strings. Los umbrales nunca son evidencia: no vienen de Meta ni de Tiendanube.
**Por qué**: la misma forma que la evidencia del panel (decisión del 2026-12-08 sobre la evidencia del fixture). Poner el nombre de la campaña en la etiqueta permite nombres con números ("Black Friday 2026") sin romper "todo número del texto está en la evidencia".
**La invalidaría**: que el panel necesite la evidencia en otra forma o el texto en otro formato numérico.

## 2026-12-08 · [analista-ads] La IA redacta y prioriza todas las recomendaciones en una sola respuesta JSON que se acepta o se descarta entera

**Qué se decide**: un `complete` por corrida con todos los hallazgos (ids locales `r1..rn`); respuesta `{"recomendaciones":[{id,titulo,cuerpo,prioridad}]}`. Se rechaza si no es JSON, falta o sobra un id, un cuerpo pasa 80 palabras, un número no está en la evidencia de su recomendación o las prioridades no son 1 a n. Un reintento con el motivo; después, plantilla para todas, con la prioridad en el orden de las reglas: (1) por gasto, (4), (2) por veces sobre la cuenta, (3). Sin hallazgos no se llama a la IA.
**Por qué**: priorizar exige ver todos los hallazgos juntos. Mezclar textos de IA y de plantilla dejaría prioridades sin explicar. El orden de plantilla pone primero la plata que hoy no vuelve.
**La invalidaría**: que con muchas campañas una sola respuesta pase el límite de tokens o falle seguido por una sola recomendación.

## 2026-12-08 · [analista-ads] Las filas incompletas se descartan y se cuentan, nunca se completan

**Qué se decide**: una fila de anuncios sin fecha `YYYY-MM-DD`, sin `campaignId` o con gasto o compras no numéricos, negativos o (compras) no enteros se descarta; un pedido sin `createdAt` o `status` también. `Analysis.ignored` dice cuántas, y `scripts/analyze-ads.ts` lo imprime.
**Por qué**: completar un gasto o una compra faltante inventa un número que después aparece como evidencia. Contarlas deja ver a la persona que hubo datos rotos.
**La invalidaría**: que un conector entregue filas parciales a propósito (por ejemplo, gasto del día en curso sin compras todavía).

## 2026-12-08 · [persistencia] La recomendación guarda `subject` y la primera escritura gana

**Qué se decide**: `recommendations` suma la columna `subject` (id de campaña o `account`), que la spec no lista, con `unique (brand_id, rule, window_start, subject)`. El id es `<rule>:<window_start>:<subject>`. Supabase guarda con `resolution=ignore-duplicates`; memoria no pisa una clave existente.
**Por qué**: la clave de idempotencia de la spec nombra el sujeto, y sin columna no hay restricción única. Con `merge-duplicates` una segunda corrida devolvería a `proposed` una recomendación que la persona ya aprobó o rechazó.
**La invalidaría**: que se quiera actualizar el texto de una recomendación todavía `proposed` en una corrida nueva de la misma ventana.

## 2026-12-08 · [evals] S014-C7 prohíbe cualquier `fetch` en `src/agents/`, no solo los que no son GET

**Qué se decide**: el chequeo falla con cualquier `fetch(`, `XMLHttpRequest`, `graph.facebook.com` o método `POST|PUT|PATCH|DELETE` en `src/agents/` fuera de los tests, y además corre el test que espía `globalThis.fetch` en los 8 casos.
**Por qué**: el agente recibe los datos ya leídos y no necesita red; un `fetch` GET sería además una segunda vía de lectura de Meta fuera de los conectores. Un grep de "método distinto de GET" no ve un `fetch` cuyo método llega en una variable.
**La invalidaría**: que un agente necesite leer algo por su cuenta; esa lectura iría a un conector.

## 2026-12-08 · [analista-ads] La migración del agente es la 0006 y `scripts/analyze-ads.ts` analiza los últimos 7 días completos

**Qué se decide**: el archivo se llama `0006_recommendations.sql` como pide la spec. El script lee la misma ventana que `scripts/weekly.ts` (7 días completos y los 7 previos), usa IA solo si están `ANTHROPIC_API_KEY` y `LLM_MODEL`, y con `--save` exige `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` y `BRAND_ID`, sumadas vacías a `.env.example`.
**Por qué**: los números siguen a las specs y no al orden de merge: 0003 es de la spec 010, 0005 de la 013 y la spec 011 reserva `0004_brand_members.sql`. Sin credenciales del modelo la spec pide plantilla, no un error.
**La invalidaría**: que la herramienta de migraciones exija números contiguos.

## 2026-12-08 · [meta-connection] El vencimiento del token de Meta se guarda en `updated_at` como vencimiento menos 60 días

**Qué se decide**: `brand_credentials` no tiene columna de vencimiento y la spec 016 no agrega migración. `supabaseTokenStore` escribe `updated_at = vencimiento - 60 días` y lee `vencimiento = updated_at + 60 días`. El `?brand=` del botón es el `brand_id` (uuid). La fila nueva nace con `store_or_account_id` vacío; una existente lo conserva.
**Por qué**: mantiene el formato que lee `workers/daily` sin tocar el esquema y el vencimiento hace ida y vuelta exacto. Una columna propia habría exigido una migración que la spec deja fuera.
**La invalidaría**: que se agregue una columna de vencimiento a `brand_credentials`, o que otra escritura de `updated_at` (como `setCredentialStatus` del proceso diario) pise el vencimiento y adelante o atrase la renovación.

## 2026-12-08 · [panel] El modo API usa el día local de Argentina y el reloj se inyecta por `AppConfig.clock`

**Qué se decide**: en modo API los períodos terminan en el día UTC−3 del reloj inyectado (por defecto `new Date()`); el fixture sigue con `TODAY` fijo. El contador de pendientes solo existe con el fixture. `.gitignore` ignora `/data/` y no `data/`.
**Por qué**: las acciones del API son de ejemplo y un número sobre ellas es una cifra falsa; `data/` sin barra inicial ignoraba también `web/src/data/`.
**La invalidaría**: que el API devuelva acciones reales, o que haya marcas fuera de UTC−3.

## 2026-12-09 · [tiendanube] El callback exige `state` firmado y los tests existentes lo llevan

**Qué se decide**: `GET /oauth/tiendanube/callback` responde 400 sin `state` válido (HMAC con `TN_CLIENT_SECRET`, vence a los 10 minutos, lleva el `brand_id`). Los tests `C4`, `C5` y `C8` de `worker.test.ts` mandan un `state` válido; sus nombres y cantidad no cambian. `TokenStore.save` recibe `brandId` como tercer parámetro opcional.
**Por qué**: `brand_credentials` se indexa por marca y sin `state` el callback no sabe a qué marca guardar el token; un código canjeado para una marca no pedida sería un token huérfano o mal asignado.
**La invalidaría**: que Tiendanube deje de devolver el `state` en el callback.

## 2026-12-09 · [tiendanube] Un fallo de la base en `store-redact` responde 500 genérico

**Qué se decide**: si el borrado en `brand_credentials` falla, `store-redact` responde 500 sin detalle; un borrado de una tienda que no está responde 200.
**Por qué**: con 200 Tiendanube no reintentaría y el token quedaría guardado tras un pedido de borrado; el 200 idempotente hace que el orden de llegada de los eventos no importe.
**La invalidaría**: que Tiendanube trate un 5xx como baja definitiva del webhook.

## 2026-12-09 · [analista-tienda] Los umbrales por defecto de las reglas v1 son 25%, 10, 15%, 30%, 5 y 3 días

**Qué se decide**: `DEFAULT_THRESHOLDS` en `src/agents/store-analyst/rules.ts`: `pendingRatePct` 25 · `minOrdersForRate` 10 · `ticketDropPct` 15 · `paidDropPct` 30 · `minPaidOrders` 5 · `staleDays` 3. Cada uno se cambia por `params.thresholds`. Todas las comparaciones son estrictas (`>`), menos los mínimos (`>=`).
**Por qué**: 15% y 30% los fija la spec. El resto no lo fija nadie: 25% de pendientes es una cuarta parte de los pedidos sin cobrar, más de lo que explican las transferencias que tardan un día; 10 pedidos y 5 cobrados evitan que una semana chica dispare por azar (con 3 pedidos, uno pendiente ya es 33%); 3 días cubre el plazo habitual de una transferencia o un pago en efectivo antes de que el pedido deje de ser "en curso". ❓ Calibrarlos con datos reales de Nikita lo cierra la persona.
**La invalidaría**: que la revisión con datos reales muestre recomendaciones que la persona descarta por ruido, o que falten las que esperaba.

## 2026-12-09 · [analista-tienda] "Pendiente" es el estado `pending` del normalizador y la tasa se mide sobre todos los pedidos válidos de la ventana

**Qué se decide**: la regla 1 divide los pedidos `pending` de la ventana por todos sus pedidos válidos, cancelados incluidos. Los estados son los de `src/connectors/tiendanube.ts`: `cancelled` si el pedido o el pago se anuló, `paid` si el pago está cobrado, `pending` en cualquier otro caso.
**Por qué**: la spec dice "sobre el total de la ventana"; un cancelado también es un pedido que no se cobró, y sacarlo inflaría la tasa sin que la persona lo vea en la evidencia, que muestra los dos conteos.
**La invalidaría**: que la persona quiera excluir los cancelados, o que el normalizador distinga pagos rechazados de pagos en espera.

## 2026-12-09 · [analista-tienda] La antigüedad se mide al último día de la ventana y la lista de pedidos a seguir no es evidencia

**Qué se decide**: un pedido `pending` entra en la regla 4 si `último día de la ventana − día del pedido > staleDays`, entre todos los pedidos recibidos (el script lee la ventana y la anterior). La evidencia es agregada: cantidad, monto y antigüedad del más viejo, con ventana desde el día del más viejo hasta el cierre. La lista (`followUp`: id, día, antigüedad, total, del más viejo al más nuevo) va en el hallazgo, la imprime `scripts/analyze-store.ts` y no va al prompt ni a `recommendations`. Sujeto `store`: una recomendación por ventana.
**Por qué**: medir contra la ventana y no contra el reloj hace la regla determinística y testeable. Los ids de pedido son datos crudos de la API: si fueran evidencia entrarían al prompt (criterio 5) y sus dígitos romperían el chequeo de números del texto. Sin nombre, email ni teléfono del comprador no hay datos personales.
**La invalidaría**: que el panel necesite mostrar la lista guardada; entonces `recommendations` necesita una columna propia para ella.

## 2026-12-09 · [analista-tienda] Ticket y caída de cobrados exigen 5 cobrados; el ticket los exige en los dos períodos

**Qué se decide**: la regla 2 corre solo con `>= minPaidOrders` cobrados en la ventana y en el período anterior; la regla 3, con `>= minPaidOrders` cobrados en el período anterior (la ventana puede tener 0, que es una caída de 100%). Sin período anterior, ninguna de las dos corre. Ticket con 2 decimales, variaciones y tasa con 1.
**Por qué**: el promedio de 1 o 2 pedidos es el precio de un producto, no un ticket; una ventana sin cobrados ya la cubre la regla 3. Sin período anterior no hay contra qué comparar y un 0 inventado dispararía las dos.
**La invalidaría**: que la persona quiera la caída del ticket aun con pocos pedidos.

## 2026-12-09 · [analista-tienda] El analista de tienda reutiliza la evidencia, `parseReply` y el límite de palabras del Analista de Ads

**Qué se decide**: `src/agents/store-analyst/evidence.ts` reexporta el contrato y el formato de `src/agents/ads-analyst/evidence.ts`, que suma la unidad `días` a las de conteo; `analyzeStore` usa `parseReply` del Analista de Ads, cuya firma pasa a pedir solo `evidence` de cada hallazgo; `MAX_BODY_WORDS` se reexporta. Plantilla, prompt y reglas son propios. Toda la evidencia lleva `source: "tiendanube"`.
**Por qué**: la spec pide reutilizar el contrato de recomendaciones; dos copias del chequeo de números terminarían aceptando textos distintos en cada agente. El cambio en el Analista de Ads no altera su comportamiento: ninguna de sus reglas usa `días`.
**La invalidaría**: que un tercer agente necesite otra forma de evidencia; entonces el contrato se muda a un módulo común de `src/agents/`.

## 2026-12-09 · [analista-tienda] La plantilla prioriza caída de cobrados, tasa de pendientes, pendientes viejos y ticket

**Qué se decide**: el orden de los hallazgos, que es la prioridad del texto de plantilla, es (3), (1), (4), (2).
**Por qué**: menos ventas cobradas es la pérdida más grande y abarca a las demás; muchos pendientes apuntan a un medio de pago roto, que sigue perdiendo pedidos; los pendientes viejos son una acción concreta pero acotada a esos pedidos; el ticket es la señal más lenta.
**La invalidaría**: que la persona, con datos reales, ordene distinto lo que hace primero.

## 2026-12-09 · [analista-tienda] Un pedido sin id, estado conocido, total numérico no negativo o moneda se descarta y se cuenta

**Qué se decide**: `validOrder` de `src/agents/store-analyst/rules.ts` exige `id` no vacío, `createdAt` con día `YYYY-MM-DD`, `status` en `paid|pending|cancelled`, `total` numérico finito `>= 0` y `currency` no vacía. `Analysis.ignored.orders` dice cuántos se descartaron y el script lo imprime. Es más estricto que `validOrder` del Analista de Ads, que solo usa fecha y estado.
**Por qué**: este agente suma totales y arma una lista por id; un total faltante o un estado desconocido inventaría un número de evidencia.
**La invalidaría**: que el conector entregue pedidos sin total a propósito (por ejemplo, borradores).

## 2026-12-09 · [analista-tienda] Las reglas que necesitan visitas, productos o clientes quedan pendientes

**Qué se decide**: no se implementan, por falta de datos en la base: conversión por visitas y abandono de checkout (visitas y carritos), productos sin stock o más vendidos (líneas de pedido), clientes recurrentes (datos de clientes) y la tasa de pendientes por medio de pago (el pedido normalizado no trae el medio). ❓ Cada una espera la spec que sume ese dato a la base; la abre la persona.
**Por qué**: la spec prohíbe inventarlas sobre datos que no hay.
**La invalidaría**: que un conector sume esos datos a los tipos normalizados.

## 2026-12-09 · [panel-agentes] Los agentes corren en el diario después del aviso y solo con lectura fresca de su fuente

**Qué se decide**: en `workers/daily`, por marca, el paso de agentes (`runAgents`, `workers/daily/src/agents.ts`) corre después del aviso de gasto sin compras, sobre la ventana `hoy − 30` a `hoy − 1` (UTC). El Analista de Ads corre solo si Meta se leyó bien en esa corrida; el de tienda, solo si Tiendanube se leyó bien. Cada agente va en su propio `try`: su error queda en `BrandResult.agents` (`error`) y en `error`, redactado, y el otro agente sigue. Redactan con el `LlmClient` de `ANTHROPIC_API_KEY` + `LLM_MODEL`; sin ellas, plantilla.
**Por qué**: correr después del aviso garantiza que una falla de un agente no lo frene (criterio 1). Sin lectura fresca, los datos guardados son de otro día y el agente propondría sobre información vieja; es el mismo criterio que ya usa la alerta.
**La invalidaría**: que la persona quiera recomendaciones aunque la lectura del día falle, o que los agentes pasen a correr en su propio cron.

## 2026-12-09 · [panel-agentes] `GET /api/recommendations` devuelve las filas guardadas, solo las de la ventana más reciente de cada agente

**Qué se decide**: la respuesta es `{ "recommendations": RecommendationRecord[] }`, con los campos y el vocabulario de la base (`agent: "ads-analyst"`, `status: "proposed"`, unidades `ARS`, `%`, `x`, `pedidos`…), sin `brand_id`. Solo van las de la ventana (`window_start`) más reciente de cada agente; las anteriores quedan en la base como historia. `?status=` filtra (`proposed|approved|rejected`; otro valor, 400). El orden lo pone el API (`sortRecommendations`). El panel traduce a su contrato en `web/src/data/recommendations.ts` (`toAgentRec`).
**Por qué**: un solo vocabulario entre base, API y spec (`POST` usa `approved|rejected`); la traducción a la vista vive en un solo archivo del panel. Como el diario corre todos los días con una ventana nueva, sin filtrar por la ventana vigente el panel acumularía una copia del mismo hallazgo por día.
**La invalidaría**: que el panel necesite el historial de recomendaciones (otra ruta o un parámetro de ventana).

## 2026-12-09 · [panel-agentes] La recomendación principal es la primera propuesta por prioridad, con Ads antes que tienda en el empate

**Qué se decide**: el API ordena por `priority` ascendente, luego por agente (`ads-analyst` antes que `store-analyst`, `AGENT_ORDER` en `workers/api/src/recommendations.ts`), luego por `id`. "Prioridad de la semana" muestra la primera `proposed` de ese orden; la cola muestra todas las demás vigentes, con su agente y su estado. Si ninguna queda `proposed`, la tarjeta dice "No queda nada por revisar" y no hay botones.
**Por qué**: la prioridad la pone cada agente para sus propias recomendaciones (1..n), así que los dos traen una "1". En el empate gana Ads porque sus hallazgos son plata que se gasta cada día que pasa; los de tienda son pedidos que ya ocurrieron. El desempate por `id` hace el orden estable entre corridas.
**La invalidaría**: que la persona, con datos reales, quiera otro criterio (por ejemplo, el monto en juego), o que un orquestador priorice entre agentes.

## 2026-12-09 · [panel-agentes] Sin recomendaciones, la Prioridad dice "Todavía no hay recomendaciones esta semana" y no inventa nada

**Qué se decide**: en modo API con la lista vacía, la Prioridad muestra el estado vacío con el título "Todavía no hay recomendaciones esta semana" y el texto "Los agentes revisan tus datos todos los días a las 8 (hora de Argentina). Cuando encuentren algo para hacer, lo vas a ver acá con el dato que lo respalda." (`EMPTY_TITLE`, `EMPTY_TEXT`). Sin tarjeta "Hacer primero", sin cola y sin rótulo "Ejemplo"; los KPIs del período siguen debajo. El encabezado muestra la ventana de la principal en lugar de la semana de ejemplo.
**Por qué**: la spec pide un estado vacío claro sin contenido inventado; la hora sale del cron diario (`0 11 * * *` UTC = 8:00 en Argentina).
**La invalidaría**: que cambie el horario del cron o que los agentes corran por marca a otra hora.

## 2026-12-09 · [panel-agentes] Aprobar o rechazar muestra el estado que devuelve la base; un 409 trae el estado actual

**Qué se decide**: `POST /api/recommendations/:id` responde 200 `{recommendation}`, 409 `{error, recommendation}` con la fila tal como está, 404 si el id no es de la marca del acceso y 400 si el cuerpo no es `{status: "approved"|"rejected"}`. En Supabase la transición es un único `PATCH … &status=eq.proposed` (atómico). El panel reemplaza la recomendación con la que devolvió el API, también en el 409; un error de red o del servidor deja la lista como estaba y avisa "No pudimos guardar tu decisión. Probá de nuevo." No hay "Deshacer": la base solo acepta transiciones desde `proposed`.
**Por qué**: si dos personas deciden la misma recomendación, la pantalla tiene que mostrar lo que quedó guardado, no lo que se tocó. Volver a `proposed` contradice la regla de la spec.
**La invalidaría**: que se quiera deshacer una decisión; entonces hace falta una transición nueva en la spec.

## 2026-12-09 · [panel-agentes] En modo API "Aprobar N" lleva a la Prioridad y la bandeja sigue sin número

**Qué se decide**: en modo API el contador del botón "Aprobar" cuenta las recomendaciones reales `proposed` (`pendingBadge(demo, actions, real)`) y el botón lleva a `#/prioridad`, donde están los botones reales. La insignia de la Bandeja de aprobaciones sigue sin número, porque la bandeja sigue mostrando acciones de ejemplo. Mientras las recomendaciones no llegaron, no hay número. El fixture queda igual: cuenta acciones y lleva a la bandeja.
**Por qué**: un contador real que lleve a una pantalla de ejemplo confundiría; la spec deja la bandeja fuera de alcance.
**Reemplaza a**: lo que la spec 018 decía del modo API ("no se muestra contador; el botón Aprobar lleva a la bandeja").
**La invalidaría**: que la bandeja pase a mostrar las recomendaciones reales.

## 2026-12-09 · [panel-agentes] El API marca "proximamente" a los agentes sin implementación

**Qué se decide**: en modo API, `buildDashboard` deja con `status: "activo"` solo a `analista-ads` y `analista-tienda` (`REAL_AGENTS`); los demás que el contenido marca activos pasan a `proximamente`, y el Creativo sigue "Después del curso". `AgentStatus` suma `proximamente` y la vista lo rotula "Próximamente". Todos siguen con `source: "example"`, porque el detalle de cada agente (qué hizo, fuentes, recomendaciones de su vista) sigue siendo de ejemplo. El fixture no cambia.
**Por qué**: la spec pide que solo los dos agentes reales aparezcan activos; el contenido de sus vistas de detalle no está en el alcance.
**La invalidaría**: que la vista de cada agente pase a leer sus recomendaciones reales.

## 2026-12-09 · [panel-agentes] ❓ Un hallazgo que sigue vigente vuelve a aparecer como propuesto al día siguiente

**Qué se decide**: se deja como está y se marca abierto. La clave de idempotencia es `(marca, regla, inicio de ventana, sujeto)` y la ventana se corre un día por corrida, así que si una campaña sigue gastando sin vender, mañana hay una fila nueva `proposed` con otra ventana, aunque hoy la persona la haya aprobado o rechazado; la decisión de hoy queda en la base, fuera de la vista vigente. ❓ Lo decide la persona: (a) dejarlo así (cada día es una propuesta nueva); (b) anclar la ventana a la semana (una por semana, "Prioridad de la semana"); (c) no volver a proponer `(regla, sujeto)` decididos en los últimos N días. Quien lo cierra: Nicolás, antes de usarlo con una marca real.
**Por qué**: la spec fija la ventana "últimos 30 días hasta el día anterior" y la idempotencia por ventana; cualquiera de (b) o (c) es una regla nueva, fuera de alcance.
**La invalidaría**: la decisión de la persona sobre (a), (b) o (c).

## 2026-12-09 · [paid-growth] El valor de las compras se lee de Meta y se guarda en ad_days.purchase_value; sin el dato el retorno es "Sin dato", nunca 0

**Qué se decide**: `fetchAdDays` pide `action_values` y `normalizeAdDays` arma `purchaseValue` desde el de tipo `purchase`: 0 en filas sin compras, ausente en filas con compras sin ese dato. `ad_days.purchase_value` (migración 0007) acepta `null` = no medido. El retorno de una campaña o de la cuenta es valor / gasto (`adReturn` en `src/metrics.ts`) y es `null` si alguna fila con compras no trae el valor. Descartado: estimar el valor con el ticket promedio de la tienda (inventa un número); mostrar solo gasto, compras y costo por compra (la spec pide retorno y valor); usar la eficiencia de marketing de la tienda por campaña (no se puede atribuir a una campaña).
**Por qué**: `ad_days` no guardaba ventas atribuidas (por eso la spec 010 dejó estos módulos de ejemplo) y la spec pide valor y retorno por campaña sin inventar nada. Las filas sincronizadas antes de 0007 quedan sin valor hasta que la sincronización vuelva a leer esos días.
**Reemplaza a**: "Paid Growth y Store Conversion siguen siendo de ejemplo" (2026-12-08, `[api]`).
**La invalidaría**: que Meta deje de informar `action_values` para la cuenta, o que el retorno se quiera medir con ventas de Tiendanube por origen.

## 2026-12-09 · [paid-growth] Una campaña se marca con retorno bajo por debajo de 1x, y sin compras aparte

**Qué se decide**: `LOW_RETURN_THRESHOLD = 1` en `web/src/data/contract.ts`, usado por el API y el fixture. El API manda `flag`: `sin-compras` si la campaña no tuvo compras, `retorno-bajo` si su retorno es menor a 1, ninguna si el retorno no está medido. El panel solo pinta: `sin-compras` resalta la fila (`row-flag`) y las dos marcas usan `ratio-low`. Orden de la tabla: retorno de mayor a menor, las de retorno no medido al final, empate por gasto y nombre. Costo por compra sin compras: "—"; retorno no medido: "Sin dato".
**Por qué**: es el mismo corte que el diseño ya usaba (`efficiency >= 1` era `ratio-ok`): por debajo de 1 la campaña devuelve menos de lo que gasta. Mover la marca al API cumple "el front no calcula negocio".
**La invalidaría**: que la marca trabaje con un retorno objetivo propio (por ejemplo 3x por margen); entonces el umbral pasa a ser de la marca.

## 2026-12-09 · [paid-growth] Paid Growth tiene cinco KPIs con variación contra el período anterior de igual largo

**Qué se decide**: retorno sobre el gasto, gasto, compras atribuidas, valor de las compras y costo por compra, de `ad_days` del rango, con variación contra `previousRange` (`null` si el anterior es 0 o falta). Tendencia diaria solo en gasto y compras. El retorno es el atribuido por Meta, no la eficiencia de marketing del Resumen (ventas cobradas de la tienda / gasto).
**Por qué**: la spec los enumera; la variación sigue la regla de los KPIs del Resumen (spec 010).
**La invalidaría**: que se quiera comparar Paid Growth contra la eficiencia de la tienda en la misma pantalla.

## 2026-12-09 · [store-conversion] La tasa de pendientes es pendientes sobre todos los pedidos del rango, cancelados incluidos

**Qué se decide**: KPIs de Store Conversion: ventas cobradas, pedidos cobrados, ticket promedio (ventas cobradas / pedidos cobrados, `null` sin cobrados) y pedidos pendientes en % de todos los pedidos del rango. Variación contra el período anterior de igual largo; sin pedidos en el anterior, `null`. El embudo va vacío (`funnel: []`) y la pantalla dice "Todavía no medimos visitas: falta conectar la analítica de la tienda.".
**Por qué**: es la misma definición que la regla 1 del Analista de tienda (spec 019): el KPI y la recomendación hablan del mismo número.
**La invalidaría**: que los cancelados distorsionen la tasa en marcas reales; entonces se excluyen de las dos a la vez.

## 2026-12-09 · [panel] Un módulo sin filas en el rango muestra un estado vacío con motivo, sin tarjetas

**Qué se decide**: sin `ad_days` en el rango el API manda Paid Growth con `kpis: []`, `campaigns: []` y `empty: "sin-anuncios"`; sin pedidos, Store Conversion con `kpis: []` y `empty: "sin-pedidos"`. La pantalla muestra el `EmptyState` existente ("Todavía no hay anuncios en este período" / "Todavía no hay pedidos en este período", con qué revisar) en lugar de las tarjetas y la tabla; las propuestas del módulo se siguen mostrando. El embudo sin medir es una línea de texto dentro de su tarjeta. Una tarjeta de propuestas vacía dice "Todavía no hay propuestas de los agentes para este módulo.".
**Por qué**: la spec prohíbe ceros disfrazados de dato; un campo `empty` explícito evita que el panel deduzca "sin datos" de una lista vacía, y reutiliza el componente de estados vacíos del diseño.
**La invalidaría**: que un período sin anuncios pero con pedidos necesite mostrar algo de Paid Growth (por ejemplo, el gasto del período anterior).

## 2026-12-09 · [api] En modo API nada viaja como ejemplo: lo de la marca sale de la base y lo no implementado es catálogo

**Qué se decide**: `buildDashboard` deja de importar `series.ts` y las listas de ejemplo de `content.ts` (`workers/api/src/brand-content.ts`). Acciones = recomendaciones vigentes (`currentRecommendations`) con su estado, módulo (`ads-analyst` → Paid Growth, `store-analyst` → Store Conversion) y agente. Agentes reales: nombre y rol del catálogo, `lastRunAt` = la `createdAt` más nueva de sus recomendaciones en hora de Argentina, "qué hizo" = ventana revisada y cuántas propuso, fuentes = lo que de verdad leen, recomendaciones = las vigentes; sin recomendaciones guardadas, sin corrida. Agentes sin implementación: "proximamente" (el Creativo, "despues-del-curso"), sin corrida, "qué hizo", fuentes ni recomendaciones. Módulos: catálogo del producto, activos solo Paid Growth y Store Conversion. Informes: los `generated` de `reports` (spec 013), del más nuevo al más viejo; titular = primera línea del texto guardado, cuerpo = el resto, puntos = ventas cobradas, gasto y compras atribuidas de sus `facts`; los `skipped` no se muestran. `priority` es `null` (la Prioridad real sale de las recomendaciones). Ningún bloque lleva `source: "example"`; el tipo y el rótulo quedan para contenido que se marque así. El fixture no cambia.
**Por qué**: decisión del dueño del producto durante esta spec: todo con los datos reales de la marca que usa el panel. Nombre, rol, qué hará y qué necesita cada módulo o agente son producto, no datos de la marca.
**Reemplaza a**: "El API marca 'proximamente' a los agentes sin implementación" (2026-12-09, `[panel-agentes]`) en la parte de `source: "example"`, y el requisito de `brand-api` "Marca como ejemplo lo que no sale de datos reales" (spec 010).
**La invalidaría**: un módulo o agente nuevo con datos reales: entra en `REAL_MODULES` o `REAL_AGENTS` de `workers/api/src/brand-content.ts`.

## 2026-12-09 · [panel] En modo API la bandeja decide con el API y no ofrece deshacer

**Qué se decide**: en modo API la bandeja muestra las acciones del API; Aprobar y Rechazar llaman a `POST /api/recommendations/:id` con el mismo cliente que la Prioridad (`decideOnApi`), y el estado que devolvió el API reemplaza al cargado (`applyRecStatuses`). Una decidida dice "Aprobada/Rechazada. No se ejecutó nada afuera." sin "Deshacer". Sin recomendaciones, "Todavía no hay recomendaciones esta semana". El contador "Aprobar N" sigue como en la spec 020 (lleva a la Prioridad, la insignia de la bandeja sin número).
**Por qué**: la base solo acepta transiciones desde `proposed`; la bandeja no puede ofrecer lo que la base no permite. Cambiar el contador no estaba pedido.
**Reemplaza a**: el porqué de "En modo API 'Aprobar N' lleva a la Prioridad y la bandeja sigue sin número" ("la bandeja sigue mostrando acciones de ejemplo"), que ya no es cierto; la regla del contador sigue.
**La invalidaría**: que se quiera llevar "Aprobar N" a la bandeja también en modo API.

## 2026-12-09 · [agentes] Una (regla, sujeto) decidida no se vuelve a proponer durante 14 días desde la decisión

**Qué se decide**: opción (c) del abierto de la spec 020. `RECENT_DECISION_DAYS = 14` en `workers/daily/src/agents.ts`. Antes de guardar, el paso de agentes descarta lo que tenga una recomendación de la misma (regla, sujeto) `approved` o `rejected` con `decidedAt` (o `createdAt` si falta) desde `hoy − 13` días. Decidida el día D, bloquea las corridas de D a D+13; la de D+14 vuelve a proponer con una fila nueva. `decideRecommendation` guarda `decidedAt` (columna `recommendations.decided_at`, migración 0007). Si un agente queda sin nada nuevo, el panel sigue mostrando su ventana anterior, con la decidida en su estado.
**Por qué**: una decisión de la persona tiene que valer más que un día; 14 días son dos semanas de "Prioridad de la semana", tiempo para ver el efecto de pausar o mover presupuesto antes de que el agente insista. Contar desde la decisión y no desde la creación evita que una recomendación decidida tarde vuelva enseguida.
**Reemplaza a**: el abierto "Un hallazgo que sigue vigente vuelve a aparecer como propuesto al día siguiente" (2026-12-09, `[panel-agentes]`).
**La invalidaría**: que en marcas reales 14 días resulte corto para pausas largas o largo para problemas que empeoran; entonces el plazo pasa a depender de la regla.

## 2026-12-09 · [base] La migración 0007 se aplica antes de desplegar la spec 021

**Qué se decide**: `db/migrations/0007_purchase_value_and_decided_at.sql` agrega `ad_days.purchase_value` y `recommendations.decided_at`. El código de la spec 021 escribe las dos columnas: desplegarlo sin la migración hace fallar la sincronización de Meta y las decisiones del panel. `docs/deploy.md` lo dice en el paso de migraciones.
**Por qué**: PostgREST rechaza un cuerpo con una columna que no existe; hacer opcional la escritura escondería el dato que la spec pide.
**La invalidaría**: un despliegue que aplique las migraciones solo.

## 2026-12-09 · [panel] El gráfico de ventas de un período sin ventas ni gasto usa escala 1

**Qué se decide**: `niceMax(0)` devuelve 1 en `web/src/components/SalesChart.tsx`.
**Por qué**: con una marca sin datos en modo API el gráfico calculaba `log10(0)` y dibujaba NaN; lo mostró el test de render de la spec 021 con una marca vacía.
**La invalidaría**: que el Resumen pase a un estado vacío propio sin gráfico.
