import { createStore } from "jotai"
import { Temporal } from "temporal-polyfill"
import { describe, expect, test } from "vitest"
import type { Item } from "../data/decode.ts"
import type { PriceUpdateWithTime, TableRow } from "../data/fetch-queue.ts"
import type { SortColumn } from "./sort.ts"
import { sortByColumnAtom, sortedRowsAtom } from "./sort.ts"
import { addRowsAtom, updatePricesAtom } from "./state.ts"

const at = (text: string) => Temporal.Instant.from(`${text}Z`)

const row = (item: Partial<Item> & Pick<Item, "id">, price: Omit<PriceUpdateWithTime, "id">) => ({
  item: {
    name: "",
    type: "food",
    cuisineCountry: "CZE",
    createdAt: at("2026-12-31T08:30:00"),
    isVegetarian: false,
    isVegan: false,
    isAlcoholic: false,
    ...item,
  } satisfies Item,
  price: { id: item.id, ...price },
})

const rows: readonly TableRow[] = [
  row(
    { id: "bun", name: "Rohlík", cuisineCountry: "CZE", isVegan: true },
    { amount: 1000, currency: "CZK", at: at("2026-12-31T10:00:05") },
  ),
  row(
    {
      id: "cider",
      name: "apple cider",
      type: "drink",
      cuisineCountry: "CHE",
      createdAt: at("2025-05-01T12:00:00"),
      isAlcoholic: true,
    },
    { amount: 20, currency: "CZK", at: at("2026-12-31T10:00:07") },
  ),
  row(
    {
      id: "cake",
      name: "Čoko dort",
      cuisineCountry: "ENG",
      createdAt: at("2026-02-15T23:00:00"),
      isVegetarian: true,
    },
    { amount: 3, currency: "EUR", at: at("2026-12-31T09:59:59") },
  ),
]

const fillTable = () => {
  const store = createStore()
  store.set(addRowsAtom, rows)

  return {
    store,
    sortBy: (column: SortColumn) => {
      store.set(sortByColumnAtom, column)
    },
    order: () => store.get(sortedRowsAtom).map(({ item }) => item.id),
  }
}

describe("AC-07: sorting by any column", () => {
  test("AC-07: rows keep their order of arrival until the user sorts", () => {
    expect(fillTable().order()).toEqual(["bun", "cider", "cake"])
  })

  test.each<[SortColumn, string, string]>([
    ["name", "cider cake bun", "bun cake cider"],
    ["type", "cider bun cake", "bun cake cider"],
    ["cuisine", "bun cake cider", "cider cake bun"],
    ["tags", "cider bun cake", "cake bun cider"],
    ["price", "cider bun cake", "cake bun cider"],
    ["createdAt", "cider cake bun", "bun cake cider"],
    ["lastUpdate", "cake bun cider", "cider bun cake"],
  ])("AC-07: %s sorts up, then down, then up again", (column, up, down) => {
    const { sortBy, order } = fillTable()

    sortBy(column)
    expect(order().join(" ")).toBe(up)
    sortBy(column)
    expect(order().join(" ")).toBe(down)
    sortBy(column)
    expect(order().join(" ")).toBe(up)
  })

  test("AC-07: text sorts in English order, where Ch comes before H", () => {
    const { store, sortBy, order } = fillTable()
    const price = { amount: 1, currency: "CZK", at: at("2026-12-31T10:00:00") } as const
    store.set(addRowsAtom, [
      row({ id: "hummus", name: "Hummus" }, price),
      row({ id: "bread", name: "Chléb" }, price),
    ])

    sortBy("name")

    expect(order()).toEqual(["cider", "bread", "cake", "hummus", "bun"])
  })

  test("AC-07: another column starts by sorting up", () => {
    const { sortBy, order } = fillTable()

    sortBy("name")
    sortBy("name")
    sortBy("price")

    expect(order()).toEqual(["cider", "bun", "cake"])
  })

  test("AC-07: a new price moves its row, and a new row lands in its place", () => {
    const { store, sortBy, order } = fillTable()
    sortBy("price")

    store.set(updatePricesAtom, [
      { id: "cider", amount: 1000.01, currency: "CZK", at: at("2026-12-31T10:00:08") },
    ])
    expect(order()).toEqual(["bun", "cider", "cake"])

    store.set(addRowsAtom, [
      row({ id: "tea" }, { amount: 2, currency: "EUR", at: at("2026-12-31T10:00:09") }),
    ])
    expect(order()).toEqual(["bun", "cider", "tea", "cake"])
  })

  test("AC-07: a new price does not sort again by a column it cannot change", () => {
    const { store, sortBy } = fillTable()
    sortBy("name")
    const before = store.get(sortedRowsAtom)

    store.set(updatePricesAtom, [
      { id: "cider", amount: 5, currency: "EUR", at: at("2026-12-31T10:00:08") },
    ])

    expect(store.get(sortedRowsAtom)).toBe(before)
  })
})
