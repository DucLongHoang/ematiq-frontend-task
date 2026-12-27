import { Tag } from "@blueprintjs/core"
import type { Item } from "../data/decode.ts"

export type TypeTagProps = { type: Item["type"] }

export function TypeTag({ type }: TypeTagProps) {
  return type === "food" ? <Tag intent="warning">Food</Tag> : <Tag intent="primary">Drink</Tag>
}
