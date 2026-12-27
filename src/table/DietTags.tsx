import { Tag } from "@blueprintjs/core"
import type { Item } from "../data/decode.ts"

export type DietTagsProps = { item: Item }

export function DietTags({ item }: DietTagsProps) {
  return (
    <>
      {item.isVegetarian && <Tag intent="success">Vegetarian</Tag>}
      {item.isVegan && (
        <Tag intent="success" minimal>
          Vegan
        </Tag>
      )}
      {item.isAlcoholic && <Tag intent="danger">Alcoholic</Tag>}
    </>
  )
}
