import { ApiError, type UploadTarget } from './api'
import { ChunkDecryptor, encryptFile, encryptFileToBytes, encryptedSize } from './chunked'

/**
 * Moving encrypted bytes between the browser and R2. The API is never in this path: it only hands
 * out the signed URLs. Large files are encrypted and uploaded one part at a time, and downloads are
 * decrypted while they arrive, so a 100 MB file never has to sit in memory more than once.
 */

/** PUT with progress (fetch cannot report upload progress, XMLHttpRequest can). */
export function putBytes(
  url: string,
  headers: Record<string, string>,
  body: Uint8Array<ArrayBuffer>,
  onProgress: (loadedBytes: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (e) => onProgress(e.loaded)
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, 'UNKNOWN', 'Upload failed')))
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK', 'Upload failed'))
    // Typeless Blob: no Content-Type header, which the presigned signature does not include
    xhr.send(new Blob([body]))
  })
}

export interface UploadOptions {
  /** Parts in flight at once: a little parallelism fills slow mobile links better. */
  concurrency?: number
  /** Tries per part before giving up (only network errors and 5xx are retried). */
  attempts?: number
  /** Wait before a retry, in ms (multiplied by the attempt number). */
  retryDelayMs?: number
  put?: typeof putBytes
}

/** Encrypts the file and uploads it: one PUT for small files, parts for large ones. */
export async function uploadEncrypted(
  target: UploadTarget,
  key: CryptoKey,
  file: Blob,
  onProgress: (fraction: number) => void,
  options: UploadOptions = {},
): Promise<void> {
  const put = options.put ?? putBytes
  const total = encryptedSize(file.size)
  if (!target.parts?.length) {
    const body = await encryptFileToBytes(key, file)
    await put(target.url ?? '', target.headers ?? {}, body, (loaded) => onProgress(loaded / total))
    return
  }
  await uploadParts(target, key, file, total, onProgress, { ...options, put })
}

async function uploadParts(
  target: UploadTarget,
  key: CryptoKey,
  file: Blob,
  total: number,
  onProgress: (fraction: number) => void,
  { concurrency = 3, attempts = 3, retryDelayMs = 1000, put = putBytes }: UploadOptions,
): Promise<void> {
  const partSize = target.partSize ?? 0
  const parts = [...(target.parts ?? [])].sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
  const progress = new Map<number, number>()
  const report = () => onProgress([...progress.values()].reduce((n, v) => n + v, 0) / total)

  const pieces: Uint8Array[] = []
  let pendingLength = 0
  const take = (n: number): Uint8Array<ArrayBuffer> => {
    const out = new Uint8Array(n)
    let at = 0
    while (at < n) {
      const piece = pieces[0]
      const used = Math.min(piece.length, n - at)
      out.set(piece.subarray(0, used), at)
      at += used
      if (used === piece.length) pieces.shift()
      else pieces[0] = piece.subarray(used)
    }
    pendingLength -= n
    return out
  }

  const inFlight = new Set<Promise<void>>()
  let failure: unknown
  let next = 0

  const sendPart = async (number: number, url: string, headers: Record<string, string>, body: Uint8Array<ArrayBuffer>) => {
    for (let attempt = 1; ; attempt++) {
      try {
        await put(url, headers, body, (loaded) => {
          progress.set(number, loaded)
          report()
        })
        progress.set(number, body.length)
        report()
        return
      } catch (e) {
        // 4xx (expired or wrong signature) will not get better by trying again
        const retryable = !(e instanceof ApiError) || e.status === 0 || e.status >= 500
        if (!retryable || attempt >= attempts) throw e
        progress.set(number, 0)
        await new Promise((r) => setTimeout(r, retryDelayMs * attempt))
      }
    }
  }

  const start = async (body: Uint8Array<ArrayBuffer>) => {
    while (inFlight.size >= concurrency) await Promise.race(inFlight)
    if (failure) throw failure
    const part = parts[next++]
    if (!part?.url) throw new Error('The server sent fewer upload parts than the file needs')
    const task: Promise<void> = sendPart(part.number ?? next, part.url, part.headers ?? {}, body)
      .catch((e) => {
        failure ??= e
      })
      .finally(() => inFlight.delete(task))
    inFlight.add(task)
  }

  for await (const piece of encryptFile(key, file)) {
    pieces.push(piece)
    pendingLength += piece.length
    while (pendingLength >= partSize) await start(take(partSize))
  }
  if (pendingLength > 0) await start(take(pendingLength))
  await Promise.all(inFlight)
  if (failure) throw failure
  if (next !== parts.length) throw new Error('The file needs fewer parts than the server prepared')
}

/**
 * Downloads and decrypts at the same time; returns the plain file. Network failures throw ApiError,
 * a wrong key or tampered data throws a plain Error.
 */
export async function downloadDecrypted(
  url: string,
  key: CryptoKey,
  totalSize: number,
  onProgress: (fraction: number) => void = () => {},
): Promise<Blob> {
  let response: Response
  try {
    response = await fetch(url)
  } catch {
    throw new ApiError(0, 'NETWORK', 'Download failed')
  }
  if (!response.ok) throw new ApiError(response.status, 'UNKNOWN', 'Download failed')

  const decryptor = new ChunkDecryptor(key, totalSize)
  // Each decrypted chunk becomes a Blob at once: the browser may keep blobs on disk, and the chunk's
  // array can be freed right away instead of all of them waiting for one big copy at the end
  const plain: Blob[] = []
  const keep = (chunks: Uint8Array<ArrayBuffer>[]) => {
    for (const chunk of chunks) plain.push(new Blob([chunk]))
  }
  if (response.body) {
    const reader = response.body.getReader()
    let received = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.length
      onProgress(Math.min(1, received / totalSize))
      keep(await decryptor.push(value))
    }
  } else {
    keep(await decryptor.push(new Uint8Array(await response.arrayBuffer())))
  }
  decryptor.finish()
  return new Blob(plain, { type: 'application/octet-stream' })
}
