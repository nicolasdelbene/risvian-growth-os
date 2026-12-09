export interface TokenStore {
  /** `brandId` es obligatorio en el almacén de Supabase (la tabla se indexa por marca); la memoria lo ignora. */
  save(storeId: string, token: string, brandId?: string): Promise<void>;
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
