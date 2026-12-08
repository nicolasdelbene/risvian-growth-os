# `.gitignore` ignora `web/src/data/`

La línea `data/` del `.gitignore` raíz (pensada para `data/sent.json`) ignora cualquier carpeta llamada `data`, también `web/src/data/`. Los archivos que ya estaban versionados siguen versionados, pero uno nuevo ahí no aparece en `git status` ni entra con `git add -A`.

- Un archivo nuevo en `web/src/data/` se agrega con `git add -f <ruta>`.
- Comprobarlo: `git check-ignore -v web/src/data/<archivo>`.
- Arreglo de fondo (pendiente de decidir por una persona): cambiar la línea a `/data/`. `S002-C9` exige la línea exacta `data/`, así que el cambio toca ese eval.
