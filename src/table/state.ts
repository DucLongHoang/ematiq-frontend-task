import type { Atom, PrimitiveAtom } from "jotai"
import { atom } from "jotai"
import { Temporal } from "temporal-polyfill"
import type { Item } from "../data/decode.ts"
import type { PriceUpdateWithTime, TableRow } from "../data/fetch-queue.ts"
import type { ConnectionStatus } from "../data/price-stream.ts"
import { formatCreatedAt, formatLastUpdate } from "../format/date.ts"
import { formatPrice } from "../format/price.ts"
import { createIsShownAtom } from "./filter.ts"

export type RowState = Readonly<{
  item: Item
  priceAtom: PrimitiveAtom<PriceUpdateWithTime>
  priceTextAtom: Atom<string>
  createdAtTextAtom: Atom<string>
  lastUpdateTextAtom: Atom<string>
  isShownAtom: Atom<boolean>
}>

export const nowAtom = atom(Temporal.ZonedDateTime.from("1970-01-01T00:00[UTC]"))

export const connectionStatusAtom = atom<ConnectionStatus | undefined>(undefined)

const rowsByIdAtom = atom<ReadonlyMap<string, RowState>>(new Map<string, RowState>())

export const rowsAtom = atom((get) => [...get(rowsByIdAtom).values()])

export const hasRowsAtom = atom((get) => get(rowsByIdAtom).size > 0)

export const hasShownRowsAtom = atom((get) =>
  get(rowsAtom).some(({ isShownAtom }) => get(isShownAtom)),
)

const createRow = ({ item, price }: TableRow): RowState => {
  const priceAtom = atom(price)
  const priceTextAtom = atom((get) => {
    const { amount, currency } = get(priceAtom)

    return formatPrice(amount, currency)
  })
  const createdAtTextAtom = atom((get) => formatCreatedAt(item.createdAt, get(nowAtom)))
  const lastUpdateTextAtom = atom((get) => formatLastUpdate(get(priceAtom).at, get(nowAtom)))
  const textAtoms = [priceTextAtom, createdAtTextAtom, lastUpdateTextAtom]

  return {
    item,
    priceAtom,
    priceTextAtom,
    createdAtTextAtom,
    lastUpdateTextAtom,
    isShownAtom: createIsShownAtom(item, textAtoms),
  }
}

export const addRowsAtom = atom(null, (get, set, rows: readonly TableRow[]) => {
  const added = rows.map((row) => [row.item.id, createRow(row)] as const)
  set(rowsByIdAtom, new Map([...get(rowsByIdAtom), ...added]))
})

export const updatePricesAtom = atom(null, (get, set, prices: readonly PriceUpdateWithTime[]) => {
  const rowsById = get(rowsByIdAtom)

  for (const price of prices) {
    const row = rowsById.get(price.id)

    if (row) {
      set(row.priceAtom, price)
    }
  }
})
