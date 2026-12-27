import { act, cleanup, render, screen, within } from "@testing-library/react"
import { Provider, createStore } from "jotai"
import type * as JsxRuntime from "react/jsx-dev-runtime"
import { Temporal } from "temporal-polyfill"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import type { Item } from "../data/decode.ts"
import type { PriceUpdateWithTime } from "../data/fetch-queue.ts"
import { PriceTable } from "./PriceTable.tsx"
import { addRowsAtom, nowAtom, updatePricesAtom } from "./state.ts"

const renderedCells = vi.hoisted((): unknown[] => [])

const hasChildren = vi.hoisted(
  () =>
    (props: unknown): props is { children: unknown } =>
      typeof props === "object" && props !== null && "children" in props,
)

vi.mock("react/jsx-dev-runtime", async (importOriginal) => {
  const runtime = await importOriginal<typeof JsxRuntime>()

  const jsxDEV: typeof runtime.jsxDEV = (...args) => {
    const [type, props] = args

    if (type === "td" && hasChildren(props)) {
      renderedCells.push(props.children)
    }

    if (type === "th") {
      renderedCells.push("header")
    }

    return runtime.jsxDEV(...args)
  }

  return { ...runtime, jsxDEV }
})

const prague = (local: string) =>
  Temporal.PlainDateTime.from(local).toZonedDateTime("Europe/Prague")

const item = (id: string, details: Partial<Item> = {}): Item => ({
  id,
  name: `Name of ${id}`,
  type: "food",
  cuisineCountry: "CZE",
  createdAt: prague("2026-12-31T08:30:00").toInstant(),
  isVegetarian: false,
  isVegan: false,
  isAlcoholic: false,
  ...details,
})

const price = (id: string, amount: number, time = "10:00:00"): PriceUpdateWithTime => ({
  id,
  amount,
  currency: "CZK",
  at: prague(`2026-12-31T${time}`).toInstant(),
})

const showTable = (items: readonly Item[]) => {
  const store = createStore()
  store.set(nowAtom, prague("2026-12-31T10:00:00"))
  store.set(
    addRowsAtom,
    items.map((shown) => ({ item: shown, price: price(shown.id, 12) })),
  )
  render(
    <Provider store={store}>
      <PriceTable />
    </Provider>,
  )

  return store
}

const cellsOf = (name: string) =>
  within(screen.getByRole("row", { name: new RegExp(name) }))
    .getAllByRole("cell")
    .map((cell) => cell.textContent.replaceAll("\u00A0", " "))

const renderedDuring = (change: () => void) => {
  renderedCells.length = 0
  act(change)

  return renderedCells.map((cell) =>
    typeof cell === "string" ? cell.replaceAll("\u00A0", " ") : cell,
  )
}

const animate = vi.fn<Element["animate"]>()

beforeEach(() => {
  renderedCells.length = 0
  animate.mockClear()
  Element.prototype.animate = animate
})

afterEach(cleanup)

describe("AC-01: a price change renders only what changed", () => {
  test("AC-01: every cell renders once when the table appears", () => {
    showTable([item("a"), item("b")])

    expect(renderedCells.filter((cell) => cell === "header")).toHaveLength(7)
    expect(renderedCells).toHaveLength(7 + 14)
  })

  test("AC-01: a new price renders only the price and last update of its row", () => {
    const store = showTable([item("a"), item("b"), item("c")])

    const rendered = renderedDuring(() => {
      store.set(updatePricesAtom, [price("b", 13.5, "10:00:01")])
    })

    expect(rendered).toEqual(["13,5 Kč", "10:00:01"])
    expect(cellsOf("Name of b").slice(4)).toEqual(["13,5 Kč", "08:30", "10:00:01"])
    expect(cellsOf("Name of a").slice(4)).toEqual(["12 Kč", "08:30", "10:00:00"])
  })

  test.each([
    ["the same price, a second later", price("a", 12, "10:00:01"), ["10:00:01"]],
    ["a new price in the same second", price("a", 13), ["13 Kč"]],
    ["a price that looks the same", price("a", 12.001), []],
  ])("AC-01: %s renders only the text that changed", (_case, update, expected) => {
    const store = showTable([item("a"), item("b")])

    expect(
      renderedDuring(() => {
        store.set(updatePricesAtom, [update])
      }),
    ).toEqual(expected)
  })

  test("AC-01: a new row renders only its own cells", () => {
    const store = showTable([item("a"), item("b")])

    const rendered = renderedDuring(() => {
      store.set(addRowsAtom, [{ item: item("c"), price: price("c", 7) }])
    })

    expect(rendered).toHaveLength(7)
    expect(rendered).toContain("Name of c")
  })
})

const names = () => screen.getAllByText(/^Name of/).map((cell) => cell.textContent)

const clickHeader = (name: string) => {
  screen.getByRole("button", { name }).click()
}

const sortDirection = (name: string) =>
  screen.getByRole("columnheader", { name }).getAttribute("aria-sort")

describe("AC-02: sorting renders no cells", () => {
  test("AC-02: rows move, and only the sorted column's header renders", () => {
    showTable([item("b"), item("c"), item("a")])

    const renderedByName = renderedDuring(() => {
      clickHeader("Name")
    })
    expect(names()).toEqual(["Name of a", "Name of b", "Name of c"])
    expect(renderedByName).toEqual(["header"])

    const renderedByNameAgain = renderedDuring(() => {
      clickHeader("Name")
    })
    expect(names()).toEqual(["Name of c", "Name of b", "Name of a"])
    expect(renderedByNameAgain).toEqual(["header"])
    expect(animate).not.toHaveBeenCalled()
  })

  test("AC-02: a price that moves its row renders only its own cells", () => {
    const store = showTable([item("a"), item("b")])
    act(() => {
      clickHeader("Price")
    })

    const rendered = renderedDuring(() => {
      store.set(updatePricesAtom, [price("a", 20, "10:00:01")])
    })

    expect(names()).toEqual(["Name of b", "Name of a"])
    expect(rendered).toEqual(["20 Kč", "10:00:01"])
  })

  test("AC-07: the header tells which way the column is sorted", () => {
    showTable([item("a")])
    expect(sortDirection("Price")).toBeNull()

    act(() => {
      clickHeader("Price")
    })
    expect(sortDirection("Price")).toBe("ascending")

    act(() => {
      clickHeader("Price")
    })
    expect(sortDirection("Price")).toBe("descending")

    act(() => {
      clickHeader("Name")
    })
    expect(sortDirection("Price")).toBeNull()
    expect(sortDirection("Name")).toBe("ascending")
  })
})

describe("AC-13: a changed price flashes", () => {
  test("AC-13: only the changed price cell flashes, once per change", () => {
    const store = showTable([item("a"), item("b")])
    const priceCell = screen.getAllByText(/Kč/)[1]

    act(() => {
      store.set(updatePricesAtom, [price("b", 13, "10:00:01")])
    })
    expect(animate.mock.contexts).toEqual([priceCell])

    act(() => {
      store.set(updatePricesAtom, [price("b", 14, "10:00:02")])
    })
    expect(animate.mock.contexts).toEqual([priceCell, priceCell])
  })

  test("AC-13: a price that looks the same does not flash", () => {
    const store = showTable([item("a")])

    act(() => {
      store.set(updatePricesAtom, [price("a", 12.001, "10:00:01")])
    })

    expect(cellsOf("Name of a").slice(4)).toEqual(["12 Kč", "08:30", "10:00:01"])
    expect(animate).not.toHaveBeenCalled()
  })

  test("AC-13: a new row does not flash", () => {
    const store = showTable([item("a")])

    act(() => {
      store.set(addRowsAtom, [{ item: item("b"), price: price("b", 7) }])
    })

    expect(animate).not.toHaveBeenCalled()
  })
})

describe("AC-06: dates", () => {
  test("AC-06: at midnight only the cells whose text changes render", () => {
    const store = showTable([
      item("a"),
      item("b", { createdAt: prague("2025-05-01T12:00:00").toInstant() }),
    ])

    const rendered = renderedDuring(() => {
      store.set(nowAtom, prague("2027-01-01T00:00:00"))
    })

    expect(rendered).toEqual(["31. 12. 2026", "31. 12. 2026", "31. 12. 2026"])
    expect(cellsOf("Name of b").slice(5)).toEqual(["1. 5. 2025", "31. 12. 2026"])
  })
})

describe("Columns", () => {
  test("the seven columns show the item", () => {
    showTable([
      item("wine", { type: "drink", cuisineCountry: "FRA", isVegan: true, isAlcoholic: true }),
      item("pie", { cuisineCountry: "ENG", isVegetarian: true }),
    ])

    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Name",
      "Type",
      "Cuisine",
      "Tags",
      "Price",
      "Creation date",
      "Last update",
    ])
    expect(cellsOf("wine").slice(0, 4)).toEqual(["Name of wine", "Drink", "🇫🇷", "VeganAlcoholic"])
    expect(screen.getByTitle("France").textContent).toBe("🇫🇷")
    expect(cellsOf("pie").slice(0, 4)).toEqual(["Name of pie", "Food", "ENG", "Vegetarian"])
  })
})
