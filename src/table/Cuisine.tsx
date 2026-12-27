import { findCountry } from "../format/country.ts"

export type CuisineProps = { code: string }

export function Cuisine({ code }: CuisineProps) {
  const country = findCountry(code)

  return country ? <span title={country.name}>{country.flag}</span> : code
}
