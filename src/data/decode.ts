import { Either, ParseResult, Schema } from "effect"
import { Temporal } from "temporal-polyfill"

export type DecodedList<A> = {
  readonly values: readonly A[]
  readonly problems: readonly string[]
}

const describeError = (error: ParseResult.ParseError) =>
  ParseResult.TreeFormatter.formatErrorSync(error)

const decodeJsonArray = Schema.decodeUnknownEither(Schema.parseJson(Schema.Array(Schema.Unknown)))

const decodeListOf = <A, I>(schema: Schema.Schema<A, I>) => {
  const decodeEntry = Schema.decodeUnknownEither(schema)

  return (input: unknown): DecodedList<A> => {
    const list = decodeJsonArray(input)

    if (Either.isLeft(list)) {
      return { values: [], problems: [describeError(list.left)] }
    }

    const entries = list.right.map((entry) => decodeEntry(entry))

    return {
      values: entries.flatMap((entry) => (Either.isRight(entry) ? [entry.right] : [])),
      problems: entries.flatMap((entry, index) =>
        Either.isLeft(entry) ? [`entry ${index}: ${describeError(entry.left)}`] : [],
      ),
    }
  }
}

const Currency = Schema.Literal("CZK", "EUR")

const PriceUpdate = Schema.transform(
  Schema.Tuple(Schema.NonEmptyString, Schema.Finite, Currency),
  Schema.Struct({ id: Schema.String, amount: Schema.Number, currency: Currency }),
  {
    strict: true,
    decode: ([id, amount, currency]) => ({ id, amount, currency }),
    encode: ({ id, amount, currency }) => [id, amount, currency] as const,
  },
)

export type PriceUpdate = typeof PriceUpdate.Type

export const decodePriceMessage = decodeListOf(PriceUpdate)

const EARLIEST_DATE = Temporal.Instant.from("0001-01-01T00:00:00Z")
const LATEST_DATE = Temporal.Instant.from("9999-12-31T00:00:00Z")

const isDisplayable = (instant: Temporal.Instant) =>
  Temporal.Instant.compare(instant, EARLIEST_DATE) >= 0 &&
  Temporal.Instant.compare(instant, LATEST_DATE) <= 0

const InstantFromString = Schema.transformOrFail(
  Schema.String,
  Schema.declare((input: unknown): input is Temporal.Instant => input instanceof Temporal.Instant),
  {
    strict: true,
    decode: (text, _options, ast) =>
      ParseResult.try({
        try: () => Temporal.Instant.from(text),
        catch: () => new ParseResult.Type(ast, text, "Expected a date and time with a time zone"),
      }),
    encode: (instant) => ParseResult.succeed(instant.toString()),
  },
)

const Flag = Schema.optionalWith(Schema.Boolean, { default: () => false })

const Item = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.String,
  type: Schema.Literal("food", "drink"),
  cuisineCountry: Schema.String,
  createdAt: InstantFromString.pipe(
    Schema.filter(isDisplayable, { message: () => "Expected a year from 1 to 9999" }),
  ),
  isVegetarian: Flag,
  isVegan: Flag,
  isAlcoholic: Flag,
})

export type Item = typeof Item.Type

export const decodeItems = decodeListOf(Item)
