import { describe, expect, test } from "vitest"
import { formatPrice } from "./price.ts"

const withPlainSpaces = (text: string) => text.replaceAll(/\s/g, " ")

describe("AC-05: prices", () => {
  test.each([
    [12, "CZK", "12 Kč"],
    [4.2, "EUR", "4,2 €"],
    [0.69, "CZK", "0,69 Kč"],
    [56.123, "CZK", "56,12 Kč"],
    [1234, "CZK", "1 234 Kč"],
    [9_876_543.2, "EUR", "9 876 543,2 €"],
  ] as const)("AC-05: %d %s reads %s", (amount, currency, expected) => {
    expect(withPlainSpaces(formatPrice(amount, currency))).toBe(expected)
  })

  test("AC-05: floating-point leftovers do not show", () => {
    expect(withPlainSpaces(formatPrice(0.1 + 0.2, "CZK"))).toBe("0,3 Kč")
  })

  test.each([
    [-0, "0 Kč"],
    [-0.001, "0 Kč"],
    [-5, "-5 Kč"],
  ])("AC-05: %d has a minus only when the shown amount is below zero", (amount, expected) => {
    expect(withPlainSpaces(formatPrice(amount, "CZK"))).toBe(expected)
  })
})
