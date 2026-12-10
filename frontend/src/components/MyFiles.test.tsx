// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider'
import { addMyFile, loadMyFiles } from '../lib/my-files'
import { MyFiles } from './MyFiles'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  localStorage.clear()
  addMyFile({
    code: 'ABC23', ownerToken: 'owner-secret', name: 'report.pdf', size: 2048, protected: false,
    createdAt: Date.now(), expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  })
})
afterEach(() => vi.unstubAllGlobals())

const renderList = () => {
  render(
    <I18nProvider lang="en">
      <MyFiles />
    </I18nProvider>,
  )
  return userEvent.setup()
}

describe('My files', () => {
  it('shows the real name, the code and the live downloads left', async () => {
    const fetchMock = vi.fn(async () => json(200, { status: 'READY', size: 2048, expiresAt: '2030-01-01T10:00:00Z', downloadsLeft: 3, protected: false }))
    vi.stubGlobal('fetch', fetchMock)

    renderList()

    expect(screen.getByTitle('report.pdf')).toBeInTheDocument()
    expect(screen.getByText('ABC23')).toBeInTheDocument()
    expect(await screen.findByText('3 downloads left')).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/api/v1/shares/ABC23/owner')
    expect(new Headers(init.headers).get('X-Owner-Token')).toBe('owner-secret')
  })

  it('deletes only after a second press, then drops the file from the list', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, { status: 'READY', size: 1, expiresAt: '2030-01-01T10:00:00Z', downloadsLeft: 1, protected: false }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = renderList()

    await user.click(screen.getByRole('button', { name: 'Delete now' }))
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'DELETE')).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Delete for good?' }))
    await vi.waitFor(() => expect(loadMyFiles()).toHaveLength(0))
    expect(screen.queryByTitle('report.pdf')).not.toBeInTheDocument()
  })

  it('marks a share that is gone on the server as ended', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { code: 'SHARE_NOT_FOUND' })))
    const user = renderList()

    expect(await screen.findByText('Ended: expired or fully downloaded')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove from list' }))
    expect(loadMyFiles()).toHaveLength(0)
  })
})
