export interface TokenRecord {
  brand: string;
  /** Token de larga duración cifrado (`crypto.encrypt`). Nunca en claro. */
  ciphertext: string;
  /** Vencimiento, ms epoch. */
  expiresAt: number;
  needsReconnect: boolean;
}

export interface TokenStore {
  get(brand: string): Promise<TokenRecord | undefined>;
  put(record: TokenRecord): Promise<void>;
  list(): Promise<TokenRecord[]>;
}

export function memoryStore(): TokenStore {
  const m = new Map<string, TokenRecord>();
  return {
    get: async (b) => m.get(b),
    put: async (r) => void m.set(r.brand, { ...r }),
    list: async () => [...m.values()].map((r) => ({ ...r })),
  };
}
