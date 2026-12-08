/** Error de un conector con el estado HTTP. El mensaje nombra la fuente y el estado, nunca la respuesta. */
export class HttpError extends Error {
  status: number;
  /** `error.code` del cuerpo de Meta, si la respuesta lo trae. */
  code?: number;
  /** `error.error_subcode` del cuerpo de Meta, si la respuesta lo trae. */
  subcode?: number;
  constructor(message: string, status: number, detail: { code?: number; subcode?: number } = {}) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = detail.code;
    this.subcode = detail.subcode;
  }
}

/** Lee `error.code` y `error.error_subcode` del cuerpo de error de Meta. Un cuerpo ilegible da `{}`: nunca lanza ni guarda el cuerpo. */
export async function readMetaErrorDetail(res: Response): Promise<{ code?: number; subcode?: number }> {
  try {
    const err = ((await res.json()) as { error?: { code?: unknown; error_subcode?: unknown } }).error;
    return {
      code: typeof err?.code === "number" ? err.code : undefined,
      subcode: typeof err?.error_subcode === "number" ? err.error_subcode : undefined,
    };
  } catch {
    return {};
  }
}

/** Credencial rechazada: 401 y 403, o 400 con `error.code` 190 (token de Meta vencido o revocado, con cualquier subcódigo). Cualquier otro error se trata como falla común. */
export function isAuthError(e: unknown): boolean {
  if (!(e instanceof HttpError)) return false;
  return e.status === 401 || e.status === 403 || (e.status === 400 && e.code === 190);
}

/** Nombre de la spec 015 para `isAuthError`. */
export const isAuthRejected = isAuthError;
