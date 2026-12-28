import { ConnectionNotice } from "./table/ConnectionNotice.tsx"
import { FilterInput } from "./table/FilterInput.tsx"
import { PriceTable } from "./table/PriceTable.tsx"
import { TableMessage } from "./table/TableMessage.tsx"

export function App() {
  return (
    <main>
      <h1>Live prices</h1>
      <div className="toolbar">
        <FilterInput />
        <ConnectionNotice />
      </div>
      <PriceTable />
      <TableMessage />
    </main>
  )
}
