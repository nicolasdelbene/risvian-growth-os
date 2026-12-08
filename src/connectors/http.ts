/** Error de un conector con el estado HTTP. El mensaje nombra la fuente y el estado, nunca la respuesta. */
export class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/** 401 y 403: la credencial venció o fue revocada. Cualquier otro error se trata como falla común. */
export function isAuthError(e: unknown): boolean {
  return e instanceof HttpError && (e.status === 401 || e.status === 403);
}
