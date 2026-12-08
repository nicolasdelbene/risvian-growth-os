/** Opciones de una completación. Lo que no se pasa lo decide la implementación. */
export interface CompleteOptions {
  system?: string;
  maxTokens?: number;
  temperature?: number;
}

/** Único contrato con un modelo de lenguaje: texto entra, texto sale. */
export interface LlmClient {
  complete(prompt: string, opts?: CompleteOptions): Promise<string>;
}
