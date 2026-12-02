import { describe, expect, it } from 'vitest'
import { PAGE_PATHS, pageFromPath } from './route'
import { codeFromPath } from './share-code'

describe('pageFromPath', () => {
  it('finds the legal and report pages', () => {
    expect(pageFromPath('/legal/terms')).toBe('terms')
    expect(pageFromPath('/legal/privacy/')).toBe('privacy')
    expect(pageFromPath('/Report')).toBe('report')
    expect(pageFromPath('/')).toBeNull()
    expect(pageFromPath('/ABC23')).toBeNull()
  })

  it('never takes a page path for a share code', () => {
    for (const path of Object.values(PAGE_PATHS)) expect(codeFromPath(path)).toBeNull()
  })
})
