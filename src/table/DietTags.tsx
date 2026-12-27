import { Tag } from "@blueprintjs/core"
import type { Item } from "../data/decode.ts"
import { tagNames } from "./tags.ts"

export type DietTagsProps = { item: Item }

export function DietTags({ item }: DietTagsProps) {
  return (
    <>
      {item.isVegetarian && <Tag intent="success">{tagNames.vegetarian}</Tag>}
      {item.isVegan && (
        <Tag intent="success" minimal>
          {tagNames.vegan}
        </Tag>
      )}
      {item.isAlcoholic && <Tag intent="danger">{tagNames.alcoholic}</Tag>}
    </>
  )
}
