export type Language = "ru" | "uk" | "en";

export interface Translations {
  buy: Record<Language, string>;
  sell: Record<Language, string>;
  buying: Record<Language, string>;
  selling: Record<Language, string>;
  available: Record<Language, string>;
  back: Record<Language, string>;
  noDeals: Record<Language, string>;
}

export interface Transaction {
  id: string;
  type: "buy" | "sell";
  amount: string;
  timestamp: number;
  expiryTime: number;
  openPrice: number;
  preliminaryResult?: "win" | "loss" | "pending";
  status: "active" | "completed";
  balanceUpdated?: boolean;
  balanceBefore?: number;
  balanceAfter?: number;
  timeToClose?: number; // in seconds
  profitLoss?: number;
} 