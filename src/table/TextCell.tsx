import type { Atom } from "jotai"
import { useAtomValue } from "jotai"

export type TextCellProps = { textAtom: Atom<string> }

export function TextCell({ textAtom }: TextCellProps) {
  return <td>{useAtomValue(textAtom)}</td>
}
