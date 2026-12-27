import type { Item } from "../data/decode.ts"

export const tagNames = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  alcoholic: "Alcoholic",
} as const

export const tagsText = ({ isVegetarian, isVegan, isAlcoholic }: Item) =>
  [
    isVegetarian && tagNames.vegetarian,
    isVegan && tagNames.vegan,
    isAlcoholic && tagNames.alcoholic,
  ]
    .filter(Boolean)
    .join(" ")
