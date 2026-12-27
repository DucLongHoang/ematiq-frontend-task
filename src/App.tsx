import { FilterInput } from "./table/FilterInput.tsx"
import { PriceTable } from "./table/PriceTable.tsx"

export function App() {
  return (
    <main>
      <h1>Live prices</h1>
      <FilterInput />
      <PriceTable />
    </main>
  )
}
