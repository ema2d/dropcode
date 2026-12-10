import { splitFileName } from '../lib/text'

/**
 * A file name on one line: a long name is cut with "…" in the middle part, but the extension
 * (".pdf", ".jpg") always stays visible, because that is what tells people what the file is.
 */
export function FileName({ name, className = '' }: { name: string; className?: string }) {
  const { base, ext } = splitFileName(name)
  return (
    <bdi dir="auto" title={name} className={`flex min-w-0 max-w-full ${className}`}>
      <span className="truncate">{base}</span>
      {ext && <span dir="ltr" className="shrink-0">{ext}</span>}
    </bdi>
  )
}
