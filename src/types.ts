export type OrderStatus = "paid" | "pending" | "cancelled";

export interface Order {
  id: string;
  createdAt: string;
  status: OrderStatus;
  total: number;
  currency: string;
}

export interface AdDay {
  date: string;
  campaignId: string;
  campaignName: string;
  spend: number;
  purchases: number;
  /**
   * Valor de las compras atribuidas por Meta (`action_values` de tipo `purchase`), en `currency`.
   * Ausente = no medido (filas leídas antes de la spec 021 o sin el dato); nunca se supone 0.
   */
  purchaseValue?: number;
  currency: string;
}
