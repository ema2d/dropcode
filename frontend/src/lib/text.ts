/**
 * Splits "holiday photos from the trip.jpeg" into the part that may be shortened and the extension
 * that must always stay visible. Names without a real extension (".env", "README", "a.") keep it all.
 */
export function splitFileName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot) : ''
  if (ext.length < 2 || ext.length > 10 || /\s/.test(ext)) return { base: name, ext: '' }
  return { base: name.slice(0, dot), ext }
}

/** Arabic-Indic (٠١٢) and Persian (۰۱۲) digits become 0-9; anything that is not a digit is dropped. */
export function toWesternDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^0-9]/g, '')
}
