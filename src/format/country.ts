import regionsByCode from "countries-list/minimal/countries.3to2.min.json"
import flagsByRegion from "countries-list/minimal/countries.emoji.min.json"

export type Country = Readonly<{ flag: string; name: string }>

const regions = new Map(Object.entries(regionsByCode))
const flags = new Map(Object.entries(flagsByRegion))
const countryNames = new Intl.DisplayNames("en", { type: "region" })

export const findCountry = (code: string): Country | undefined => {
  const region = regions.get(code)
  const flag = region && flags.get(region)

  return region && flag ? { flag, name: countryNames.of(region) ?? code } : undefined
}
