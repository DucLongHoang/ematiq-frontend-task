import { HTMLTable } from "@blueprintjs/core"
import { useAtomValue } from "jotai"
import { PriceRow } from "./PriceRow.tsx"
import { rowsAtom } from "./state.ts"

const columns = ["Name", "Type", "Cuisine", "Tags", "Price", "Creation date", "Last update"]

export function PriceTable() {
  const rows = useAtomValue(rowsAtom)

  return (
    <HTMLTable compact striped>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <PriceRow key={row.item.id} row={row} />
        ))}
      </tbody>
    </HTMLTable>
  )
}
