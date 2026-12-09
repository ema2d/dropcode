import type { Key } from './strings'

const FORMS = {
  option: ['downloadsOne', 'downloadsTwo', 'downloadsOption', 'downloadsMany'],
  left: ['downloadsLeftOne', 'downloadsLeftTwo', 'downloadsLeft', 'downloadsLeftMany'],
} as const satisfies Record<string, readonly [Key, Key, Key, Key]>

/**
 * "3 downloads" / "باقي ٢٠ تحميل": Arabic counts take a different noun form for
 * 1, 2, 3–10 and 11+, so pick the string by the number, then fill in {n}.
 */
export function downloadsText(t: (key: Key) => string, locale: string, n: number, kind: keyof typeof FORMS): string {
  const [one, two, few, many] = FORMS[kind]
  const key = n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? few : many
  return t(key).replace('{n}', new Intl.NumberFormat(locale).format(n))
}
