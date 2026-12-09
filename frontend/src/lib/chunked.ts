/**
 * File encryption in chunks, so a file never has to sit in memory whole (up to 100 MB on a phone).
 *
 * Layout (format 2):
 *   header: 1 byte version (2) || 8 random bytes (nonce prefix)
 *   then one AES-256-GCM chunk per CHUNK_BYTES of plaintext, each = ciphertext || 16-byte tag
 *
 * Every chunk has its own 12-byte nonce: the 8-byte random prefix || the chunk index (big-endian).
 * The "additional data" of each chunk is [version, isLast], so the GCM tag also proves:
 *   - the order (a moved chunk has the wrong index in its nonce and fails),
 *   - the end (a file cut after a full chunk fails, because that chunk was not marked last).
 * A changed byte anywhere fails, exactly like the one-shot format before.
 */

export const CHUNK_BYTES = 8 * 1024 * 1024
const VERSION = 2
const PREFIX_BYTES = 8
export const HEADER_BYTES = 1 + PREFIX_BYTES
const TAG_BYTES = 16

/** Size after encryption: what the server is told and what R2 stores. */
export function encryptedSize(plainBytes: number): number {
  return HEADER_BYTES + plainBytes + chunkCount(plainBytes) * TAG_BYTES
}

function chunkCount(plainBytes: number): number {
  return Math.max(1, Math.ceil(plainBytes / CHUNK_BYTES))
}

function nonce(prefix: Uint8Array, index: number): Uint8Array<ArrayBuffer> {
  const iv = new Uint8Array(12)
  iv.set(prefix)
  new DataView(iv.buffer).setUint32(PREFIX_BYTES, index)
  return iv
}

function aad(isLast: boolean): Uint8Array<ArrayBuffer> {
  return new Uint8Array([VERSION, isLast ? 1 : 0])
}

/** Yields the header, then each encrypted chunk. Reads the file one chunk at a time. */
export async function* encryptFile(key: CryptoKey, file: Blob): AsyncGenerator<Uint8Array<ArrayBuffer>> {
  const prefix = crypto.getRandomValues(new Uint8Array(PREFIX_BYTES))
  const header = new Uint8Array(HEADER_BYTES)
  header[0] = VERSION
  header.set(prefix, 1)
  yield header

  const count = chunkCount(file.size)
  for (let i = 0; i < count; i++) {
    const plain = await file.slice(i * CHUNK_BYTES, Math.min((i + 1) * CHUNK_BYTES, file.size)).arrayBuffer()
    const sealed = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce(prefix, i), additionalData: aad(i === count - 1) },
      key,
      plain,
    )
    yield new Uint8Array(sealed)
  }
}

/** The whole encrypted file in one array: for small files, which are uploaded in one request. */
export async function encryptFileToBytes(key: CryptoKey, file: Blob): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(encryptedSize(file.size))
  let at = 0
  for await (const piece of encryptFile(key, file)) {
    out.set(piece, at)
    at += piece.length
  }
  return out
}

/**
 * Decrypts a stream of encrypted bytes as they arrive (any piece sizes), holding at most about one
 * chunk at a time. Throws on a wrong key, any tampering, a missing end or extra bytes.
 *
 * @param totalSize the encrypted size the server reported, used to know where each chunk ends
 */
export class ChunkDecryptor {
  // Bytes received but not used yet, kept as the pieces they arrived in: each byte is copied
  // once, when its chunk is complete (network pieces are often only 16-64 KB)
  private pending: Uint8Array[] = []
  private pendingLength = 0
  private prefix: Uint8Array | null = null
  private index = 0
  private readonly chunkLengths: number[]

  constructor(
    private readonly key: CryptoKey,
    totalSize: number,
  ) {
    const body = totalSize - HEADER_BYTES
    const count = Math.max(1, Math.ceil(body / (CHUNK_BYTES + TAG_BYTES)))
    const last = body - (count - 1) * (CHUNK_BYTES + TAG_BYTES)
    if (body < TAG_BYTES || last < TAG_BYTES) throw new Error('Invalid encrypted size')
    this.chunkLengths = [...Array(count - 1).fill(CHUNK_BYTES + TAG_BYTES), last]
  }

  /** Feed the next bytes; returns the plaintext chunks completed by them. */
  async push(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>[]> {
    if (bytes.length > 0) {
      this.pending.push(bytes)
      this.pendingLength += bytes.length
    }
    const out: Uint8Array<ArrayBuffer>[] = []
    if (!this.prefix) {
      if (this.pendingLength < HEADER_BYTES) return out
      const header = this.take(HEADER_BYTES)
      if (header[0] !== VERSION) throw new Error('Unknown file format')
      this.prefix = header.slice(1)
    }
    while (this.index < this.chunkLengths.length && this.pendingLength >= this.chunkLengths[this.index]) {
      const isLast = this.index === this.chunkLengths.length - 1
      const sealed = this.take(this.chunkLengths[this.index])
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: nonce(this.prefix, this.index), additionalData: aad(isLast) },
        this.key,
        sealed,
      )
      out.push(new Uint8Array(plain))
      this.index++
    }
    if (this.index === this.chunkLengths.length && this.pendingLength > 0) throw new Error('Unexpected extra bytes')
    return out
  }

  /** Call after the last bytes: throws if the file ended early. */
  finish(): void {
    if (this.index !== this.chunkLengths.length) throw new Error('File ended early')
  }

  /** Removes exactly n bytes from the front of the pending pieces. */
  private take(n: number): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(n)
    let at = 0
    while (at < n) {
      const piece = this.pending[0]
      const used = Math.min(piece.length, n - at)
      out.set(piece.subarray(0, used), at)
      at += used
      if (used === piece.length) this.pending.shift()
      else this.pending[0] = piece.subarray(used)
    }
    this.pendingLength -= n
    return out
  }
}

/** Decrypts a whole encrypted file held in memory (small files, tests). */
export async function decryptFileBytes(key: CryptoKey, encrypted: Uint8Array): Promise<Uint8Array<ArrayBuffer>[]> {
  const decryptor = new ChunkDecryptor(key, encrypted.length)
  const parts = await decryptor.push(encrypted)
  decryptor.finish()
  return parts
}
