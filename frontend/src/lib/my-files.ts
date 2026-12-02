import { useSyncExternalStore } from 'react'

/**
 * "My files": the shares sent from this browser, kept only on this device (localStorage).
 * Nothing about them leaves the device except the owner token, which proves to the server
 * that this browser uploaded the share (to see its status or delete it early).
 */
export interface MyFile {
  code: string
  ownerToken: string
  /** The real file name: known here because this device chose the file. */
  name: string
  size: number
  protected: boolean
  createdAt: number
  expiresAt: string
}

const KEY = 'dropcode.myFiles.v1'
const EVENT = 'dropcode:my-files'
const MAX = 30

function isMyFile(x: unknown): x is MyFile {
  const f = x as MyFile
  return typeof f === 'object' && f !== null && typeof f.code === 'string' && typeof f.ownerToken === 'string'
    && typeof f.name === 'string' && typeof f.expiresAt === 'string'
}

function read(): MyFile[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isMyFile) : []
  } catch {
    return []
  }
}

function write(files: MyFile[]) {
  localStorage.setItem(KEY, JSON.stringify(files))
  cache = undefined
  window.dispatchEvent(new Event(EVENT))
}

/** Expired shares are gone on the server too, so they are dropped from the list. */
export function loadMyFiles(now = Date.now()): MyFile[] {
  const all = read()
  const live = all.filter((f) => Date.parse(f.expiresAt) > now)
  if (live.length !== all.length) localStorage.setItem(KEY, JSON.stringify(live))
  return live
}

export function addMyFile(file: MyFile) {
  write([file, ...read().filter((f) => f.code !== file.code)].slice(0, MAX))
}

export function removeMyFile(code: string) {
  write(read().filter((f) => f.code !== code))
}

let cache: MyFile[] | undefined

function snapshot(): MyFile[] {
  cache ??= loadMyFiles()
  return cache
}

function subscribe(onChange: () => void) {
  const handler = () => {
    cache = undefined
    onChange()
  }
  window.addEventListener(EVENT, handler)
  window.addEventListener('storage', handler) // another tab changed the list
  return () => {
    window.removeEventListener(EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

/** The list, kept in sync across components and tabs. */
export function useMyFiles(): MyFile[] {
  return useSyncExternalStore(subscribe, snapshot, () => [])
}
