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
  currency: string;
}
