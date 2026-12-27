import type { Atom } from "jotai"
import { atom } from "jotai"
import type { Item } from "../data/decode.ts"
import { findCountry } from "../format/country.ts"
import { tagsText } from "./tags.ts"

export const filterTextAtom = atom("")

const normalizeText = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/(?<=\d)\s+(?=\d)/g, "")
    .replaceAll(/\s+/g, " ")
    .toLowerCase()

const queryAtom = atom((get) => normalizeText(get(filterTextAtom)).trim())

const itemTexts = (item: Item) => {
  const country = findCountry(item.cuisineCountry)

  return [
    item.name,
    item.type,
    item.cuisineCountry,
    country?.name ?? "",
    country?.flag ?? "",
    tagsText(item),
  ]
}

export const createIsShownAtom = (item: Item, textAtoms: ReadonlyArray<Atom<string>>) =>
  atom((get) => {
    const query = get(queryAtom)
    const texts = [...itemTexts(item), ...textAtoms.map((textAtom) => get(textAtom))]

    return texts.some((text) => normalizeText(text).includes(query))
  })
