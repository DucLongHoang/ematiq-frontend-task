import { Tag } from "@blueprintjs/core"
import { useAtomValue } from "jotai"
import { connectionStatusAtom } from "./state.ts"

export function ConnectionNotice() {
  const status = useAtomValue(connectionStatusAtom)

  return (
    <output>
      {status === "disconnected" && (
        <Tag intent="danger" size="large">
          Disconnected, trying to reconnect. Prices may be out of date.
        </Tag>
      )}
    </output>
  )
}
