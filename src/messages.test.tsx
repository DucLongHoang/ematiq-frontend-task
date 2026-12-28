import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider, createStore } from "jotai"
import { Temporal } from "temporal-polyfill"
import { afterEach, describe, expect, test } from "vitest"
import { App } from "./App.tsx"
import type { TableRow } from "./data/fetch-queue.ts"
import { addRowsAtom, connectionStatusAtom } from "./table/state.ts"

const at = Temporal.Instant.from("2026-12-31T08:30:00Z")

const pie: TableRow = {
  item: {
    id: "pie",
    name: "Cheese pie",
    type: "food",
    cuisineCountry: "ENG",
    createdAt: at,
    isVegetarian: true,
    isVegan: false,
    isAlcoholic: false,
  },
  price: { id: "pie", amount: 12, currency: "CZK", at },
}

const WAITING = "Waiting for the first prices…"
const NO_MATCHES = "No items match the filter."
const DISCONNECTED = "Disconnected, trying to reconnect. Prices may be out of date."

const showPage = () => {
  const store = createStore()
  render(
    <Provider store={store}>
      <App />
    </Provider>,
  )

  return store
}

const messages = () =>
  screen
    .getAllByRole("status")
    .map((status) => status.textContent)
    .filter((text) => text !== "")

const typeFilter = (value: string) => {
  fireEvent.change(screen.getByRole("searchbox", { name: "Filter" }), { target: { value } })
}

afterEach(cleanup)

describe("AC-14: an empty table says why", () => {
  test("AC-14: it waits for the first prices, even with a filter typed", () => {
    const store = showPage()
    expect(messages()).toEqual([WAITING])

    typeFilter("pie")
    expect(messages()).toEqual([WAITING])

    act(() => {
      store.set(addRowsAtom, [pie])
    })
    expect(messages()).toEqual([])
  })

  test("AC-14: a filter without matches says so until something matches", () => {
    const store = showPage()
    act(() => {
      store.set(addRowsAtom, [pie])
    })

    typeFilter("cake")
    expect(messages()).toEqual([NO_MATCHES])

    act(() => {
      store.set(addRowsAtom, [{ ...pie, item: { ...pie.item, id: "cake", name: "Cake" } }])
    })
    expect(messages()).toEqual([])
  })
})

describe("AC-12: the page shows a lost connection", () => {
  test("AC-12: the notice shows until the stream is back, and the rows stay", () => {
    const store = showPage()
    act(() => {
      store.set(addRowsAtom, [pie])
      store.set(connectionStatusAtom, "connected")
    })
    expect(messages()).toEqual([])

    act(() => {
      store.set(connectionStatusAtom, "disconnected")
    })
    expect(messages()).toEqual([DISCONNECTED])
    expect(screen.getByRole("cell", { name: "Cheese pie" })).toBeDefined()

    act(() => {
      store.set(connectionStatusAtom, "connected")
    })
    expect(messages()).toEqual([])
  })
})
