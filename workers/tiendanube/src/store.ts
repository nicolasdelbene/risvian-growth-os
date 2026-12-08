export interface TokenStore {
  save(storeId: string, token: string): Promise<void>;
  get(storeId: string): Promise<string | null>;
  remove(storeId: string): Promise<void>;
}

export function memoryStore(): TokenStore {
  const m = new Map<string, string>();
  return {
    async save(storeId, token) { m.set(storeId, token); },
    async get(storeId) { return m.get(storeId) ?? null; },
    async remove(storeId) { m.delete(storeId); },
  };
}
