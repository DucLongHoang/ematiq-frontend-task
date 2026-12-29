import { Temporal } from "temporal-polyfill"
import { describe, expect, test } from "vitest"
import { decodeItems, decodePriceMessage } from "./decode.ts"

const coffee = {
  id: "item-1",
  name: "Irish Coffee",
  description: "Coffee with Irish whiskey, sugar, and topped with cream.",
  type: "drink",
  cuisineCountry: "IRL",
  createdAt: "2025-01-16T12:20:26.408Z",
  isVegetarian: true,
  isVegan: false,
  isAlcoholic: true,
}

const unreadable = [
  ["text that is not JSON", "<!DOCTYPE html>"],
  ["cut-off JSON", '[["item-1", 12'],
  ["an empty string", ""],
  ["JSON that is not a list", '{"id":"item-1"}'],
  ["null", "null"],
  ["binary data", new ArrayBuffer(8)],
] as const

describe("AC-09: price messages", () => {
  test("AC-09: reads every price change in order", () => {
    const message = JSON.stringify([
      ["item-1", 160.32, "CZK"],
      ["item-2", 9.9412, "EUR"],
    ])

    expect(decodePriceMessage(message)).toEqual({
      values: [
        { id: "item-1", amount: 160.32, currency: "CZK" },
        { id: "item-2", amount: 9.9412, currency: "EUR" },
      ],
      problems: [],
    })
  })

  test.each([
    ["an unknown currency", '["bad", 1, "USD"]'],
    ["a price as text", '["bad", "1", "CZK"]'],
    ["a missing price", '["bad", null, "CZK"]'],
    ["a price too large for a number", '["bad", 1e999, "CZK"]'],
    ["a numeric id", '[1, 1, "CZK"]'],
    ["an empty id", '["", 1, "CZK"]'],
    ["a missing currency", '["bad", 1]'],
    ["an entry that is not a list", '{"id":"bad"}'],
  ])("AC-09: %s costs only that entry", (_case, bad) => {
    const result = decodePriceMessage(`[["a", 1, "CZK"], ${bad}, ["b", 2, "EUR"]]`)

    expect(result.values.map(({ id }) => id)).toEqual(["a", "b"])
    expect(result.problems).toHaveLength(1)
    expect(result.problems[0]).toContain("entry 1")
  })

  test.each(unreadable)("AC-09: %s gives no values and one problem", (_case, message) => {
    const result = decodePriceMessage(message)

    expect(result.values).toEqual([])
    expect(result.problems).toHaveLength(1)
  })
})

describe("AC-09: item responses", () => {
  test("AC-09: reads an item", () => {
    expect(decodeItems(JSON.stringify([coffee]))).toEqual({
      values: [
        {
          id: "item-1",
          name: "Irish Coffee",
          type: "drink",
          cuisineCountry: "IRL",
          createdAt: Temporal.Instant.from("2025-01-16T12:20:26.408Z"),
          isVegetarian: true,
          isVegan: false,
          isAlcoholic: true,
        },
      ],
      problems: [],
    })
  })

  test("AC-09: reads the creation date as an exact moment", () => {
    const [item] = decodeItems(JSON.stringify([coffee])).values

    expect(item?.createdAt.toString()).toBe("2025-01-16T12:20:26.408Z")
  })

  test("AC-09: missing flags are false", () => {
    const { isVegetarian: _a, isVegan: _b, isAlcoholic: _c, ...withoutFlags } = coffee

    expect(decodeItems(JSON.stringify([withoutFlags])).values).toMatchObject([
      { isVegetarian: false, isVegan: false, isAlcoholic: false },
    ])
  })

  test("AC-09: a field the table does not show cannot cost the item", () => {
    const result = decodeItems(JSON.stringify([{ ...coffee, description: null, extra: 1 }]))

    expect(result.values).toHaveLength(1)
    expect(result.problems).toEqual([])
  })

  test.each([
    ["an unknown type", { type: "dessert" }],
    ["a missing name", { name: undefined }],
    ["an unreadable date", { createdAt: "yesterday" }],
    ["a date without a time zone", { createdAt: "2025-01-16T12:20:26" }],
    ["a date too far in the future to display", { createdAt: "+275760-09-13T00:00:00Z" }],
    ["a date too far in the past to display", { createdAt: "-271821-04-20T00:00:00Z" }],
    ["a flag as text", { isVegan: "yes" }],
  ])("AC-09: %s costs only that item", (_case, change) => {
    const items = [
      { ...coffee, id: "a" },
      { ...coffee, ...change },
      { ...coffee, id: "b" },
    ]
    const result = decodeItems(JSON.stringify(items))

    expect(result.values.map(({ id }) => id)).toEqual(["a", "b"])
    expect(result.problems).toHaveLength(1)
    expect(result.problems[0]).toContain("entry 1")
  })

  test.each(unreadable)("AC-09: %s gives no values and one problem", (_case, body) => {
    const result = decodeItems(body)

    expect(result.values).toEqual([])
    expect(result.problems).toHaveLength(1)
  })
})
