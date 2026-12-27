import type { Atom } from "jotai"
import { useAtomValue } from "jotai"
import type { ReactNode } from "react"

export type HideableRowProps = { isShownAtom: Atom<boolean>; children: ReactNode }

export function HideableRow({ isShownAtom, children }: HideableRowProps) {
  const isShown = useAtomValue(isShownAtom)

  return <tr hidden={!isShown}>{children}</tr>
}
