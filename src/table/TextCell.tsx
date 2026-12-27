import type { Atom } from "jotai"
import { useAtomValue } from "jotai"

export type TextCellProps = { textAtom: Atom<string> }

export function TextCell({ textAtom }: TextCellProps) {
  const text = useAtomValue(textAtom)

  return <td>{text}</td>
}
