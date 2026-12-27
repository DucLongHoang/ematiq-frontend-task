import { memo } from "react"
import { Cuisine } from "./Cuisine.tsx"
import { DietTags } from "./DietTags.tsx"
import { HideableRow } from "./HideableRow.tsx"
import { PriceCell } from "./PriceCell.tsx"
import { TextCell } from "./TextCell.tsx"
import { TypeTag } from "./TypeTag.tsx"
import type { RowState } from "./state.ts"

export type PriceRowProps = { row: RowState }

export const PriceRow = memo(function PriceRow({ row }: PriceRowProps) {
  const { item } = row

  return (
    <HideableRow isShownAtom={row.isShownAtom}>
      <td>{item.name}</td>
      <td>
        <TypeTag type={item.type} />
      </td>
      <td>
        <Cuisine code={item.cuisineCountry} />
      </td>
      <td>
        <DietTags item={item} />
      </td>
      <PriceCell priceTextAtom={row.priceTextAtom} />
      <TextCell textAtom={row.createdAtTextAtom} />
      <TextCell textAtom={row.lastUpdateTextAtom} />
    </HideableRow>
  )
})
