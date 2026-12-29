export type Currency = "CZK" | "EUR"

const createFormatter = (currency: Currency) =>
  new Intl.NumberFormat("cs-CZ", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    signDisplay: "negative",
  })

const formatters: Readonly<Record<Currency, Intl.NumberFormat>> = {
  CZK: createFormatter("CZK"),
  EUR: createFormatter("EUR"),
}

export const formatPrice = (amount: number, currency: Currency): string =>
  formatters[currency].format(amount)
