import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { FakeBackend } from './fake-backend'

let backend: FakeBackend

test.beforeEach(async ({ page }) => {
  backend = new FakeBackend()
  await backend.install(page)
})

const TEXT = 'Hello from Dropcode — مرحبا 👋'

async function sendFile(page: Page, options: { password?: string; downloads?: string } = {}) {
  await page.goto('/')
  await page.getByTestId('file-input').setInputFiles({
    name: 'hello.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(TEXT),
  })
  if (options.downloads) await page.getByLabel('Downloads allowed').selectOption(options.downloads)
  if (options.password) {
    await page.getByRole('button', { name: 'Protect with a password' }).click()
    await page.getByLabel('Password', { exact: true }).fill(options.password)
  }
  await page.getByRole('button', { name: 'Get code', exact: true }).click()
  const code = (await page.getByTestId('share-code').textContent())!.trim()
  expect(code).toMatch(/^[23456789A-HJKMNP-Z]{5}$/)
  return code
}

async function downloadFrom(page: Page, code: string, password?: string) {
  await page.goto(`/${code}`)
  if (password) await page.getByLabel('Password', { exact: true }).fill(password)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download', exact: true }).click(),
  ])
  return { name: download.suggestedFilename(), text: (await readFile((await download.path())!)).toString() }
}

test('sends and receives a file; only ciphertext reaches storage', async ({ page }) => {
  const code = await sendFile(page)

  // Storage got encrypted bytes, never the plain text or the file name
  const stored = backend.objects.get(code)!
  expect(stored.toString()).not.toContain('Hello')
  expect(backend.shares.get(code)!.encMeta).not.toContain('hello')

  const file = await downloadFrom(page, code)
  expect(file).toEqual({ name: 'hello.txt', text: TEXT })

  // One download allowed: the code is gone now
  await page.goto(`/${code}`)
  await expect(page.getByRole('alert')).toHaveText('No file found for this code, or it has expired.')
})

test('password-protected file: the key never leaves the browser', async ({ page }) => {
  const code = await sendFile(page, { password: 'correct horse', downloads: '3' })

  const share = backend.shares.get(code)!
  expect(share.protected).toBe(true)
  expect(share.fileKey).toBeUndefined()
  expect(share.authToken).toBeTruthy()

  await page.goto(`/${code}`)
  await expect(page.getByText('Password protected')).toBeVisible()
  await page.getByLabel('Password', { exact: true }).fill('wrong')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Wrong password.')

  const file = await downloadFrom(page, code, 'correct horse')
  expect(file.text).toBe(TEXT)
  expect(backend.shares.get(code)!.remaining).toBe(2)
})

test('typing a code in the receive half', async ({ page }) => {
  const code = await sendFile(page)
  await page.goto('/')
  // no tabs: sending and receiving are both on the page
  await expect(page.getByRole('heading', { name: 'Got a code?' })).toBeVisible()
  await page.getByLabel('Character 1').pressSequentially(code.toLowerCase())
  await expect(page.getByText('A file is waiting for you')).toBeVisible()
})

test('shows the human check when the API asks for it, then retries', async ({ page }) => {
  const code = await sendFile(page)
  backend.captchaRequired = true

  await page.goto(`/${code}`)
  await expect(page.getByText('Confirm you are human to continue.')).toBeVisible()
  await page.getByRole('button', { name: 'I am human' }).click()

  await expect(page.getByText('A file is waiting for you')).toBeVisible()
  expect(backend.turnstileTokens).toEqual(['fake-turnstile-token'])
})

test('rejects files over 30 MB before uploading anything', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('file-input').setInputFiles({
    name: 'big.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(30 * 1024 * 1024),
  })
  await expect(page.getByRole('alert')).toHaveText('The file is larger than 30 MB.')
  await expect(page.getByRole('button', { name: 'Get code', exact: true })).toBeDisabled()
  expect(backend.shares.size).toBe(0)
})

test('Why Dropcode opens with four reasons and closes with Escape', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Why Dropcode' }).filter({ visible: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Why Dropcode' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('listitem')).toHaveCount(4)
  await expect(dialog.getByText('Any device, no app')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // focus goes back to the button that opened it
  await expect(page.getByRole('button', { name: 'Why Dropcode' }).filter({ visible: true })).toBeFocused()
})

test('copy buttons confirm with a check', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const code = await sendFile(page)
  await page.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code)
})

test.describe('Arabic', () => {
  test.use({ locale: 'ar-SA' })

  test('uses a right-to-left layout and can switch to English', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { name: 'أرسل ملف' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'عندك كود؟' })).toBeVisible()

    // the switch is in the header on phones and in the receive half on wide screens: use the visible one
    await page.getByRole('button', { name: 'Switch to English' }).filter({ visible: true }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.getByRole('heading', { name: 'Send a file' })).toBeVisible()
  })
})
