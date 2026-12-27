import { HTMLTable } from "@blueprintjs/core"
import { ColumnHeader } from "./ColumnHeader.tsx"
import { TableBody } from "./TableBody.tsx"

export function PriceTable() {
  return (
    <HTMLTable compact className="price-table">
      <thead>
        <tr>
          <ColumnHeader column="name" label="Name" />
          <ColumnHeader column="type" label="Type" />
          <ColumnHeader column="cuisine" label="Cuisine" />
          <ColumnHeader column="tags" label="Tags" />
          <ColumnHeader column="price" label="Price" />
          <ColumnHeader column="createdAt" label="Creation date" />
          <ColumnHeader column="lastUpdate" label="Last update" />
        </tr>
      </thead>
      <TableBody />
    </HTMLTable>
  )
}
