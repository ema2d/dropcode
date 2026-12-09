import { describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 30_000 })
import { CHUNK_BYTES, ChunkDecryptor, HEADER_BYTES, decryptFileBytes, encryptFile, encryptFileToBytes, encryptedSize } from './chunked'
import { generateFileKey } from './crypto'

const TAG = 16

function sample(size: number): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(size)
  for (let i = 0; i < size; i++) data[i] = (i * 31 + 7) & 0xff
  return data
}

/** Byte comparison that stays fast on 16 MB arrays (toEqual walks them element by element). */
function same(a: Uint8Array, b: Uint8Array): boolean {
  return Buffer.from(a.buffer, a.byteOffset, a.length).equals(Buffer.from(b.buffer, b.byteOffset, b.length))
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

describe('chunked file encryption', () => {
  it('round-trips files of every shape: empty, tiny, exactly one chunk, several chunks', async () => {
    const { key } = await generateFileKey()
    for (const size of [0, 1, 1000, CHUNK_BYTES, CHUNK_BYTES + 1, 2 * CHUNK_BYTES + 12345]) {
      const plain = sample(size)
      const encrypted = await encryptFileToBytes(key, new Blob([plain]))
      expect(encrypted.length).toBe(encryptedSize(size))
      expect(same(join(await decryptFileBytes(key, encrypted)), plain)).toBe(true)
    }
  })

  it('predicts the encrypted size the server is told', () => {
    expect(encryptedSize(0)).toBe(HEADER_BYTES + TAG)
    expect(encryptedSize(CHUNK_BYTES)).toBe(HEADER_BYTES + CHUNK_BYTES + TAG)
    expect(encryptedSize(CHUNK_BYTES + 1)).toBe(HEADER_BYTES + CHUNK_BYTES + 1 + 2 * TAG)
  })

  it('decrypts a stream that arrives in odd-sized pieces, without needing the whole file', async () => {
    const { key } = await generateFileKey()
    const plain = sample(CHUNK_BYTES * 2 + 500)
    const encrypted = await encryptFileToBytes(key, new Blob([plain]))
    const decryptor = new ChunkDecryptor(key, encrypted.length)
    const out: Uint8Array[] = []
    // 64 KB pieces, like a real network stream
    for (let at = 0; at < encrypted.length; at += 65_536) {
      out.push(...(await decryptor.push(encrypted.subarray(at, at + 65_536))))
    }
    decryptor.finish()
    expect(out).toHaveLength(3)
    expect(same(join(out), plain)).toBe(true)
  })

  it('yields one piece per chunk, so memory stays at about one chunk', async () => {
    const { key } = await generateFileKey()
    const sizes: number[] = []
    for await (const piece of encryptFile(key, new Blob([sample(CHUNK_BYTES * 2 + 10)]))) sizes.push(piece.length)
    expect(sizes).toEqual([HEADER_BYTES, CHUNK_BYTES + TAG, CHUNK_BYTES + TAG, 10 + TAG])
  })

  it('fails with the wrong key', async () => {
    const { key } = await generateFileKey()
    const { key: other } = await generateFileKey()
    const encrypted = await encryptFileToBytes(key, new Blob([sample(100)]))
    await expect(decryptFileBytes(other, encrypted)).rejects.toThrow()
  })

  it('fails if any byte was changed', async () => {
    const { key } = await generateFileKey()
    const encrypted = await encryptFileToBytes(key, new Blob([sample(CHUNK_BYTES + 100)]))
    for (const at of [3, HEADER_BYTES + 5, encrypted.length - 1]) {
      const tampered = encrypted.slice()
      tampered[at] ^= 1
      await expect(decryptFileBytes(key, tampered)).rejects.toThrow()
    }
  })

  it('fails if two chunks are swapped', async () => {
    const { key } = await generateFileKey()
    const encrypted = await encryptFileToBytes(key, new Blob([sample(CHUNK_BYTES * 2 + 1)]))
    const c = CHUNK_BYTES + TAG
    const first = encrypted.slice(HEADER_BYTES, HEADER_BYTES + c)
    const second = encrypted.slice(HEADER_BYTES + c, HEADER_BYTES + 2 * c)
    const swapped = encrypted.slice()
    swapped.set(second, HEADER_BYTES)
    swapped.set(first, HEADER_BYTES + c)
    await expect(decryptFileBytes(key, swapped)).rejects.toThrow()
  })

  it('fails if the file was cut after a whole chunk (the end is authenticated)', async () => {
    const { key } = await generateFileKey()
    const encrypted = await encryptFileToBytes(key, new Blob([sample(CHUNK_BYTES * 2)]))
    const cut = encrypted.slice(0, HEADER_BYTES + CHUNK_BYTES + TAG)
    await expect(decryptFileBytes(key, cut)).rejects.toThrow()
  })

  it('fails if the stream ends early or brings extra bytes', async () => {
    const { key } = await generateFileKey()
    const encrypted = await encryptFileToBytes(key, new Blob([sample(5000)]))

    const short = new ChunkDecryptor(key, encrypted.length)
    await short.push(encrypted.subarray(0, encrypted.length - 10))
    expect(() => short.finish()).toThrow('ended early')

    const long = new ChunkDecryptor(key, encrypted.length)
    const extra = new Uint8Array(encrypted.length + 3)
    extra.set(encrypted)
    await expect(long.push(extra)).rejects.toThrow('extra bytes')
  })

  it('refuses an unknown format version', async () => {
    const { key } = await generateFileKey()
    const encrypted = await encryptFileToBytes(key, new Blob([sample(10)]))
    encrypted[0] = 1
    await expect(decryptFileBytes(key, encrypted)).rejects.toThrow('Unknown file format')
  })
})
