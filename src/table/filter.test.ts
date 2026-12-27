import { createStore } from "jotai"
import { Temporal } from "temporal-polyfill"
import { describe, expect, test } from "vitest"
import type { TableRow } from "../data/fetch-queue.ts"
import { filterTextAtom } from "./filter.ts"
import { addRowsAtom, nowAtom, rowsAtom, updatePricesAtom } from "./state.ts"

const prague = (local: string) =>
  Temporal.PlainDateTime.from(local).toZonedDateTime("Europe/Prague")

const at = (local: string) => prague(local).toInstant()

const rows: readonly TableRow[] = [
  {
    item: {
      id: "sauce",
      name: "Svíčková  na smetaně",
      type: "food",
      cuisineCountry: "CZE",
      createdAt: at("2025-05-01T12:00:00"),
      isVegetarian: false,
      isVegan: false,
      isAlcoholic: false,
    },
    price: { id: "sauce", amount: 1234, currency: "CZK", at: at("2026-12-31T10:00:05") },
  },
  {
    item: {
      id: "cider",
      name: "Apple cider",
      type: "drink",
      cuisineCountry: "CHE",
      createdAt: at("2026-12-31T08:30:00"),
      isVegetarian: false,
      isVegan: true,
      isAlcoholic: true,
    },
    price: { id: "cider", amount: 20, currency: "CZK", at: at("2026-12-31T10:00:07") },
  },
  {
    item: {
      id: "pie",
      name: "Cheese pie",
      type: "food",
      cuisineCountry: "ENG",
      createdAt: at("2026-02-15T23:00:00"),
      isVegetarian: true,
      isVegan: false,
      isAlcoholic: false,
    },
    price: { id: "pie", amount: 3.5, currency: "EUR", at: at("2026-12-30T09:00:00") },
  },
]

const fillTable = () => {
  const store = createStore()
  store.set(nowAtom, prague("2026-12-31T10:00:10"))
  store.set(addRowsAtom, rows)

  return {
    store,
    shownFor: (filterText: string) => {
      store.set(filterTextAtom, filterText)

      return store
        .get(rowsAtom)
        .filter((row) => store.get(row.isShownAtom))
        .map(({ item }) => item.id)
        .join(" ")
    },
  }
}

describe("AC-08: filtering by any column", () => {
  test.each([
    ["nothing", "", "sauce cider pie"],
    ["only spaces", "  ", "sauce cider pie"],
    ["name", "pie", "pie"],
    ["type", "Drink", "cider"],
    ["tag", "vegetarian", "pie"],
    ["every tag", "vegan alcoholic", "cider"],
    ["price", "3,5 €", "pie"],
    ["currency", "Kč", "sauce cider"],
    ["creation time today", "08:30", "cider"],
    ["creation date in another year", "1. 5. 2025", "sauce"],
    ["last update today", "10:00:0", "sauce cider"],
    ["last update on another day", "30. 12.", "pie"],
    ["text that is in no column", "pizza", ""],
    ["text from two columns", "pie food", ""],
    ["words without the space between them", "applecider", ""],
  ])("AC-08: %s", (_case, filterText, expected) => {
    expect(fillTable().shownFor(filterText)).toBe(expected)
  })

  test.each([
    ["no accents", "svickova", "sauce"],
    ["other accents", "ápplé", "cider"],
    ["capitals", "APPLE", "cider"],
    ["spaces around it", " apple ", "cider"],
    ["one space for two", "svickova na", "sauce"],
    ["a plain space in a price", "1 234", "sauce"],
    ["a non-breaking space in a price", "1\u00A0234", "sauce"],
    ["a narrow non-breaking space in a price", "1\u202F234", "sauce"],
    ["no space in a price", "1234", "sauce"],
  ])("AC-08: %s makes no difference", (_case, filterText, expected) => {
    expect(fillTable().shownFor(filterText)).toBe(expected)
  })

  test.each([
    ["flag", "🇨🇭", "cider"],
    ["country code", "che", "cider pie"],
    ["country name", "switzer", "cider"],
    ["code without a flag", "eng", "pie"],
  ])("AC-08: a cuisine matches by %s", (_case, filterText, expected) => {
    expect(fillTable().shownFor(filterText)).toBe(expected)
  })

  test("AC-08: a new price is matched as soon as it arrives", () => {
    const { store, shownFor } = fillTable()
    expect(shownFor("20 Kč")).toBe("cider")

    store.set(updatePricesAtom, [
      { id: "cider", amount: 21, currency: "CZK", at: at("2026-12-31T10:00:09") },
      { id: "sauce", amount: 20, currency: "CZK", at: at("2026-12-31T10:00:09") },
    ])

    expect(shownFor("20 Kč")).toBe("sauce")
  })
})
