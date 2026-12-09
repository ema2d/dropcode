// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { addMyFile, loadMyFiles, removeMyFile, type MyFile } from './my-files'

const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString()
const file = (code: string, expiresAt = inAnHour()): MyFile => ({
  code, ownerToken: `token-${code}`, name: `${code}.pdf`, size: 10, protected: false, createdAt: Date.now(), expiresAt,
})

beforeEach(() => localStorage.clear())

describe('My files store', () => {
  it('keeps the newest first and does not duplicate a code', () => {
    addMyFile(file('AAAAA'))
    addMyFile(file('BBBBB'))
    addMyFile(file('AAAAA'))
    expect(loadMyFiles().map((f) => f.code)).toEqual(['AAAAA', 'BBBBB'])
  })

  it('drops expired shares on load', () => {
    addMyFile(file('OLD22', new Date(Date.now() - 1000).toISOString()))
    addMyFile(file('NEW22'))
    expect(loadMyFiles().map((f) => f.code)).toEqual(['NEW22'])
    expect(localStorage.getItem('dropcode.myFiles.v1')).not.toContain('OLD22')
  })

  it('removes one file', () => {
    addMyFile(file('AAAAA'))
    addMyFile(file('BBBBB'))
    removeMyFile('AAAAA')
    expect(loadMyFiles().map((f) => f.code)).toEqual(['BBBBB'])
  })

  it('keeps at most 30', () => {
    for (let i = 0; i < 35; i++) addMyFile(file(`CODE${i}`))
    expect(loadMyFiles()).toHaveLength(30)
  })

  it('survives broken or foreign data in storage', () => {
    localStorage.setItem('dropcode.myFiles.v1', '{not json')
    expect(loadMyFiles()).toEqual([])
    localStorage.setItem('dropcode.myFiles.v1', JSON.stringify([{ code: 1 }, 'x', file('GOOD2')]))
    expect(loadMyFiles().map((f) => f.code)).toEqual(['GOOD2'])
  })
})
