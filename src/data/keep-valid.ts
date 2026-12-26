import { Effect } from "effect";
import type { DecodedList } from "./decode.ts";

export const keepValid = <A>(
  source: string,
  { values, problems }: DecodedList<A>,
): Effect.Effect<readonly A[]> =>
  Effect.gen(function* () {
    for (const problem of problems) {
      yield* Effect.logWarning(`Dropped invalid data from ${source}: ${problem}`);
    }

    return values;
  });
