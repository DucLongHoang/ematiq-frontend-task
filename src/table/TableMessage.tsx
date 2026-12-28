import { useAtomValue } from "jotai"
import { hasRowsAtom, hasShownRowsAtom } from "./state.ts"

export function TableMessage() {
  const hasRows = useAtomValue(hasRowsAtom)
  const hasShownRows = useAtomValue(hasShownRowsAtom)
  const message = hasRows ? "No items match the filter." : "Waiting for the first prices…"

  return <output className="table-message">{!hasShownRows && message}</output>
}
