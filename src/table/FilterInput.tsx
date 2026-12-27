import { InputGroup } from "@blueprintjs/core"
import { useAtom } from "jotai"
import { filterTextAtom } from "./filter.ts"

export function FilterInput() {
  const [filterText, setFilterText] = useAtom(filterTextAtom)

  return (
    <InputGroup
      type="search"
      className="filter-input"
      aria-label="Filter"
      placeholder="Filter by any column"
      value={filterText}
      onValueChange={setFilterText}
    />
  )
}
