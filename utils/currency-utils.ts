import type { CurrencyId } from "@/app/types/app"

const FIAT_CURRENCIES: CurrencyId[] = ["RUB", "KZT", "BYN"]

export function isFiatCurrency(currencyId: CurrencyId): boolean {
  return FIAT_CURRENCIES.includes(currencyId)
}