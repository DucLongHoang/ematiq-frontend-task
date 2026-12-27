import { useAtomValue } from "jotai"
import { PriceRow } from "./PriceRow.tsx"
import { sortedRowsAtom } from "./sort.ts"

export function TableBody() {
  const rows = useAtomValue(sortedRowsAtom)

  return (
    <tbody>
      {rows.map((row) => (
        <PriceRow key={row.item.id} row={row} />
      ))}
    </tbody>
  )
}
