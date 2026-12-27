import type { Atom } from "jotai"
import { useAtomValue, useStore } from "jotai"

const FLASH_KEYFRAMES = [{ backgroundColor: "#f5d33f" }, {}]
const FLASH_OPTIONS = { duration: 1100, easing: "ease-out" }

export type PriceCellProps = { priceTextAtom: Atom<string> }

export function PriceCell({ priceTextAtom }: PriceCellProps) {
  const store = useStore()
  const priceText = useAtomValue(priceTextAtom)

  const flashOnChange = (cell: HTMLTableCellElement | null) =>
    store.sub(priceTextAtom, () => {
      cell?.animate(FLASH_KEYFRAMES, FLASH_OPTIONS)
    })

  return <td ref={flashOnChange}>{priceText}</td>
}
