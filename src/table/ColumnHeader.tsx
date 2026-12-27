import { useAtomValue, useSetAtom } from "jotai"
import type { SortColumn, SortDirection } from "./sort.ts"
import { sortByColumnAtom, sortDirectionAtoms } from "./sort.ts"

const ARROWS: Readonly<Record<SortDirection, string>> = { ascending: "▲", descending: "▼" }

export type ColumnHeaderProps = { column: SortColumn; label: string }

export function ColumnHeader({ column, label }: ColumnHeaderProps) {
  const direction = useAtomValue(sortDirectionAtoms[column])
  const sortByColumn = useSetAtom(sortByColumnAtom)

  const handleClick = () => {
    sortByColumn(column)
  }

  return (
    <th scope="col" aria-sort={direction}>
      <button type="button" className="sort-button" onClick={handleClick}>
        {label}
        <span className="sort-arrow" aria-hidden>
          {direction && ARROWS[direction]}
        </span>
      </button>
    </th>
  )
}
