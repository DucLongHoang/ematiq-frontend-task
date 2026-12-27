import { describe, expect, test } from "vitest"
import { findCountry } from "./country.ts"

describe("Cuisine countries", () => {
  test.each([
    ["CZE", "🇨🇿", "Czechia"],
    ["USA", "🇺🇸", "United States"],
    ["CHE", "🇨🇭", "Switzerland"],
    ["DEU", "🇩🇪", "Germany"],
  ])("%s has the flag %s and the name %s", (code, flag, name) => {
    expect(findCountry(code)).toEqual({ flag, name })
  })

  test.each(["ENG", "", "constructor"])("%j has no flag", (code) => {
    expect(findCountry(code)).toBeUndefined()
  })
})
