import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type UploadTarget } from './api'
import { CHUNK_BYTES, decryptFileBytes, encryptFileToBytes, encryptedSize } from './chunked'
import { generateFileKey } from './crypto'
import { downloadDecrypted, uploadEncrypted, type UploadOptions } from './transfer'

vi.setConfig({ testTimeout: 30_000 })
afterEach(() => vi.unstubAllGlobals())

const PART = 8 * 1024 * 1024

function sample(size: number): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(size)
  for (let i = 0; i < size; i++) data[i] = (i * 13 + 5) & 0xff
  return data
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  return Buffer.from(a.buffer, a.byteOffset, a.length).equals(Buffer.from(b.buffer, b.byteOffset, b.length))
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function multipartTarget(total: number): UploadTarget {
  const count = Math.ceil(total / PART)
  return {
    partSize: PART,
    parts: Array.from({ length: count }, (_, i) => ({ number: i + 1, url: `https://r2/part/${i + 1}`, headers: {} })),
  }
}

/** A fake R2 that remembers what each URL received. */
function fakeStorage(fail: (url: string, attempt: number) => ApiError | null = () => null) {
  const received = new Map<string, Uint8Array>()
  const attempts = new Map<string, number>()
  let inFlight = 0
  let maxInFlight = 0
  const put: NonNullable<UploadOptions['put']> = async (url, _headers, body, onProgress) => {
    const attempt = (attempts.get(url) ?? 0) + 1
    attempts.set(url, attempt)
    inFlight++
    maxInFlight = Math.max(maxInFlight, inFlight)
    await new Promise((r) => setTimeout(r, 5))
    inFlight--
    const error = fail(url, attempt)
    if (error) throw error
    onProgress(body.length)
    received.set(url, body)
  }
  return { put, received, attempts, maxInFlight: () => maxInFlight }
}

describe('uploadEncrypted', () => {
  it('sends a small file in one PUT', async () => {
    const { key } = await generateFileKey()
    const storage = fakeStorage()
    const progress: number[] = []

    await uploadEncrypted({ url: 'https://r2/put', headers: {} }, key, new Blob([sample(1000)]), (p) => progress.push(p), { put: storage.put })

    const body = storage.received.get('https://r2/put')!
    expect(body.length).toBe(encryptedSize(1000))
    expect(same(join(await decryptFileBytes(key, body)), sample(1000))).toBe(true)
    expect(progress.at(-1)).toBe(1)
  })

  it('cuts a large file into equal parts that join back into a decryptable file', async () => {
    const { key } = await generateFileKey()
    const plain = sample(2 * CHUNK_BYTES + 777)
    const total = encryptedSize(plain.length)
    const storage = fakeStorage()
    const progress: number[] = []

    await uploadEncrypted(multipartTarget(total), key, new Blob([plain]), (p) => progress.push(p), { put: storage.put })

    const parts = [1, 2, 3].map((n) => storage.received.get(`https://r2/part/${n}`)!)
    expect(parts.map((p) => p.length)).toEqual([PART, PART, total - 2 * PART])
    expect(same(join(await decryptFileBytes(key, join(parts))), plain)).toBe(true)
    expect(progress.at(-1)).toBeCloseTo(1)
    expect(storage.maxInFlight()).toBeLessThanOrEqual(3)
  })

  it('retries a part that failed on the network, without resending the others', async () => {
    const { key } = await generateFileKey()
    const plain = sample(CHUNK_BYTES + 10)
    const storage = fakeStorage((url, attempt) => (url.endsWith('/2') && attempt === 1 ? new ApiError(0, 'NETWORK', 'offline') : null))

    await uploadEncrypted(multipartTarget(encryptedSize(plain.length)), key, new Blob([plain]), () => {}, {
      put: storage.put,
      retryDelayMs: 1,
    })

    expect(storage.attempts.get('https://r2/part/1')).toBe(1)
    expect(storage.attempts.get('https://r2/part/2')).toBe(2)
  })

  it('does not retry an expired or wrong signature (403), and reports the failure', async () => {
    const { key } = await generateFileKey()
    const plain = sample(CHUNK_BYTES + 10)
    const storage = fakeStorage((url) => (url.endsWith('/1') ? new ApiError(403, 'UNKNOWN', 'forbidden') : null))

    await expect(
      uploadEncrypted(multipartTarget(encryptedSize(plain.length)), key, new Blob([plain]), () => {}, { put: storage.put, retryDelayMs: 1 }),
    ).rejects.toMatchObject({ status: 403 })
    expect(storage.attempts.get('https://r2/part/1')).toBe(1)
  })

  it('gives up after the last attempt', async () => {
    const { key } = await generateFileKey()
    const plain = sample(CHUNK_BYTES + 10)
    const storage = fakeStorage(() => new ApiError(503, 'UNKNOWN', 'busy'))

    await expect(
      uploadEncrypted(multipartTarget(encryptedSize(plain.length)), key, new Blob([plain]), () => {}, {
        put: storage.put,
        attempts: 2,
        retryDelayMs: 1,
      }),
    ).rejects.toMatchObject({ status: 503 })
  })
})

describe('downloadDecrypted', () => {
  it('decrypts a stream as it arrives and reports progress', async () => {
    const { key } = await generateFileKey()
    const plain = sample(CHUNK_BYTES + 4000)
    const encrypted = await encryptFileToBytes(key, new Blob([plain]))
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let at = 0; at < encrypted.length; at += 65_536) controller.enqueue(encrypted.slice(at, at + 65_536))
        controller.close()
      },
    })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream)))
    const progress: number[] = []

    const blob = await downloadDecrypted('https://r2/get', key, encrypted.length, (p) => progress.push(p))

    expect(blob.type).toBe('application/octet-stream')
    expect(same(new Uint8Array(await blob.arrayBuffer()), plain)).toBe(true)
    expect(progress.at(-1)).toBe(1)
  })

  it('turns network trouble into ApiError and bad data into a plain Error', async () => {
    const { key } = await generateFileKey()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    await expect(downloadDecrypted('https://r2/get', key, 100)).rejects.toBeInstanceOf(ApiError)

    vi.stubGlobal('fetch', vi.fn(async () => new Response('gone', { status: 404 })))
    await expect(downloadDecrypted('https://r2/get', key, 100)).rejects.toMatchObject({ status: 404 })

    const encrypted = await encryptFileToBytes(key, new Blob([sample(100)]))
    encrypted[20] ^= 1
    vi.stubGlobal('fetch', vi.fn(async () => new Response(encrypted)))
    const error = await downloadDecrypted('https://r2/get', key, encrypted.length).catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(ApiError)
  })
})
