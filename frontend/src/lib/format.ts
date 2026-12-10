/** Largest encrypted file the server accepts (500 MB). */
export const MAX_FILE_BYTES = 500 * 1024 * 1024
/**
 * Above this, iPhones and iPads may run out of memory while the file is put together before saving
 * (Safari keeps it in memory and cannot stream to disk): the receive page warns first.
 */
export const IOS_LARGE_DOWNLOAD_BYTES = 200 * 1024 * 1024
/** Above this (50 MB, encrypted) a file may be kept for at most 1 hour. */
export const LARGE_FILE_BYTES = 50 * 1024 * 1024

export function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`
}

export function formatDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/**
 * Always a plain download. The type in the file's metadata comes from whoever uploaded it: "text/html"
 * could make some browsers (iOS Safari) open the file as a page inside this site instead of saving it.
 * The operating system still knows the kind of file from its name.
 */
export function saveBlob(data: Blob, name: string) {
  const url = URL.createObjectURL(data.type === 'application/octet-stream' ? data : new Blob([data], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Expiry for people: just the time when it is today ("4:01 AM"), otherwise a short date and time. */
export function formatExpiry(iso: string, locale: string, now: Date = new Date()): string {
  const date = new Date(iso)
  const sameDay = date.toDateString() === now.toDateString()
  return new Intl.DateTimeFormat(locale, sameDay ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
