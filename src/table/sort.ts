import type { Atom, Getter } from "jotai"
import { atom } from "jotai"
import { Temporal } from "temporal-polyfill"
import type { Item } from "../data/decode.ts"
import type { PriceUpdateWithTime } from "../data/fetch-queue.ts"
import { findCountry } from "../format/country.ts"
import type { RowState } from "./state.ts"
import { rowsAtom } from "./state.ts"
import { tagNames } from "./tags.ts"

export type SortColumn = "name" | "type" | "cuisine" | "tags" | "price" | "createdAt" | "lastUpdate"

export type SortDirection = "ascending" | "descending"

type Sort = Readonly<{ column: SortColumn; direction: SortDirection }>

type CompareRows = (a: RowState, b: RowState, get: Getter) => number

const { compare: compareTexts } = new Intl.Collator("en")

const cuisineText = ({ cuisineCountry }: Item) =>
  findCountry(cuisineCountry)?.name ?? cuisineCountry

const tagsText = ({ isVegetarian, isVegan, isAlcoholic }: Item) =>
  [
    isVegetarian && tagNames.vegetarian,
    isVegan && tagNames.vegan,
    isAlcoholic && tagNames.alcoholic,
  ]
    .filter(Boolean)
    .join(" ")

const comparePrices = (a: PriceUpdateWithTime, b: PriceUpdateWithTime) =>
  compareTexts(a.currency, b.currency) || a.amount - b.amount

const compareRowsBy: Readonly<Record<SortColumn, CompareRows>> = {
  name: (a, b) => compareTexts(a.item.name, b.item.name),
  type: (a, b) => compareTexts(a.item.type, b.item.type),
  cuisine: (a, b) => compareTexts(cuisineText(a.item), cuisineText(b.item)),
  tags: (a, b) => compareTexts(tagsText(a.item), tagsText(b.item)),
  price: (a, b, get) => comparePrices(get(a.priceAtom), get(b.priceAtom)),
  createdAt: (a, b) => Temporal.Instant.compare(a.item.createdAt, b.item.createdAt),
  lastUpdate: (a, b, get) => Temporal.Instant.compare(get(a.priceAtom).at, get(b.priceAtom).at),
}

const sortAtom = atom<Sort | undefined>(undefined)

const createDirectionAtom = (column: SortColumn) =>
  atom((get) => {
    const sort = get(sortAtom)

    return sort?.column === column ? sort.direction : undefined
  })

export const sortDirectionAtoms: Readonly<Record<SortColumn, Atom<SortDirection | undefined>>> = {
  name: createDirectionAtom("name"),
  type: createDirectionAtom("type"),
  cuisine: createDirectionAtom("cuisine"),
  tags: createDirectionAtom("tags"),
  price: createDirectionAtom("price"),
  createdAt: createDirectionAtom("createdAt"),
  lastUpdate: createDirectionAtom("lastUpdate"),
}

export const sortByColumnAtom = atom(null, (get, set, column: SortColumn) => {
  const isAscending = get(sortDirectionAtoms[column]) === "ascending"
  set(sortAtom, { column, direction: isAscending ? "descending" : "ascending" })
})

export const sortedRowsAtom = atom((get) => {
  const rows = get(rowsAtom)
  const sort = get(sortAtom)

  if (!sort) {
    return rows
  }

  const compareRows = compareRowsBy[sort.column]
  const sign = sort.direction === "ascending" ? 1 : -1

  return rows.toSorted((a, b) => sign * compareRows(a, b, get))
})
