import { readFile, truncate, writeFile } from 'node:fs/promises'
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
  if (options.downloads) await page.getByRole('textbox', { name: 'Downloads allowed' }).fill(options.downloads)
  if (options.password) {
    await page.getByRole('button', { name: 'Protect with a password' }).click()
    await page.getByLabel('Password', { exact: true }).fill(options.password)
  }
  await page.getByRole('button', { name: 'Share file', exact: true }).click()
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

test('typing a code in Receive shows the real file name', async ({ page }) => {
  const code = await sendFile(page)
  await page.goto('/')
  await page.getByRole('tab', { name: 'Receive' }).click()
  await page.getByLabel('Character 1').pressSequentially(code.toLowerCase())
  // scoped to the tool: the same name also appears under My files
  await expect(page.getByRole('main').getByText('hello.txt')).toBeVisible()
})

test('shows the human check when the API asks for it, then retries', async ({ page }) => {
  const code = await sendFile(page)
  backend.captchaRequired = true

  await page.goto(`/${code}`)
  await expect(page.getByText('Confirm you are human to continue.')).toBeVisible()
  await page.getByRole('button', { name: 'I am human' }).click()

  // scoped to the tool: the same name also appears under My files
  await expect(page.getByRole('main').getByText('hello.txt')).toBeVisible()
  expect(backend.turnstileTokens).toEqual(['fake-turnstile-token'])
})

/** Big test files go through disk: Playwright cannot pass more than 50 MB as an in-memory buffer. */
async function bigFile(name: string, size: number): Promise<string> {
  const path = test.info().outputPath(name)
  const data = Buffer.alloc(size)
  for (let i = 0; i < size; i += 4096) data.writeUInt32BE((i * 2654435761) >>> 0, i)
  await writeFile(path, data)
  return path
}

test('rejects files over 500 MB before uploading anything', async ({ page }) => {
  await page.goto('/')
  // a sparse file: 500 MB on paper, almost nothing on disk or in memory (the size check never reads it)
  const path = test.info().outputPath('too-big.bin')
  await writeFile(path, '')
  await truncate(path, 500 * 1024 * 1024)
  await page.getByTestId('file-input').setInputFiles(path)
  await expect(page.getByRole('alert')).toHaveText('The file is larger than 500 MB.')
  // the file was refused, so there is nothing to send: no options, no Get code button
  await expect(page.getByRole('button', { name: 'Share file', exact: true })).toHaveCount(0)
  expect(backend.shares.size).toBe(0)
})

test('a 60 MB file: kept 24 hours at most, uploaded in parts, downloaded intact', async ({ page }) => {
  test.setTimeout(120_000)
  const path = await bigFile('video.bin', 60 * 1024 * 1024)
  await page.goto('/')
  await page.getByTestId('file-input').setInputFiles(path)

  // over 50 MB: a day at most, so no 7 days
  await expect(page.getByText('Files over 50 MB are kept for 24 hours at most.')).toBeVisible()
  const expiry = page.getByLabel('Expires after')
  await expect(expiry.locator('option')).toHaveText(['15 minutes', '1 hour', '3 hours', '24 hours'])

  await page.getByRole('button', { name: 'Share file', exact: true }).click()
  const code = (await page.getByTestId('share-code').textContent({ timeout: 60_000 }))!.trim()

  // stored encrypted, joined from equal 8 MB parts, a few at a time
  const stored = backend.objects.get(code)!
  expect(stored.length).toBeGreaterThan(60 * 1024 * 1024)
  expect(backend.maxPartsInFlight).toBeGreaterThan(1)
  expect(backend.maxPartsInFlight).toBeLessThanOrEqual(3)

  await page.goto(`/${code}`)
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.getByRole('button', { name: 'Download', exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('video.bin')
  const received = await readFile((await download.path())!)
  expect(received.equals(await readFile(path))).toBe(true)
})

test('scrolling down explains why and how', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Learn more' }).click()
  await expect(page.getByRole('heading', { name: 'Why Dropcode' })).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible()
  await expect(page.getByText('Any device, no app')).toBeVisible()
})

test('contact links go to X @eemaddx in a new tab', async ({ page }) => {
  await page.goto('/')
  const links = page.getByRole('link', { name: 'Dropcode on X (opens in a new tab)' })
  await expect(links).toHaveCount(2)
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('href', 'https://x.com/eemaddx')
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
})

test('My files: the upload is listed on this device and can be deleted early', async ({ page }) => {
  const code = await sendFile(page, { downloads: '30' })

  await page.getByRole('link', { name: /My files/ }).click()
  const item = page.getByRole('listitem').filter({ hasText: 'hello.txt' })
  await expect(item).toContainText(code)
  await expect(item).toContainText('30 downloads left')

  // still listed after a reload: it lives in this browser
  await page.reload()
  await expect(page.getByRole('listitem').filter({ hasText: 'hello.txt' })).toBeVisible()

  await page.getByRole('button', { name: 'Delete now' }).click()
  await page.getByRole('button', { name: 'Delete for good?' }).click()
  await expect(page.getByText('hello.txt')).toHaveCount(0)
  expect(backend.shares.has(code)).toBe(false)

  // the code no longer works for anyone
  await page.goto(`/${code}`)
  await expect(page.getByRole('alert')).toHaveText('No file found for this code, or it has expired.')
})

test('copy buttons confirm with a check', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const code = await sendFile(page)
  const tool = page.getByRole('main')
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(tool.getByRole('button', { name: 'Copied', exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code)
})

test.describe('Arabic', () => {
  test.use({ locale: 'ar-SA' })

  test('uses a right-to-left layout and can switch to English', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('tab', { name: 'إرسال' })).toBeVisible()

    await page.getByRole('button', { name: 'Switch to English' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.getByRole('tab', { name: 'Send' })).toBeVisible()
  })
})

test('the footer leads to the terms and the privacy page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }).click()
  await expect(page).toHaveURL(/\/legal\/terms$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible()

  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What data do we collect?' })).toBeVisible()

  await page.getByRole('contentinfo').getByRole('link', { name: 'Security' }).click()
  await expect(page).toHaveURL(/\/legal\/security$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Security' })).toBeVisible()

  await page.getByRole('link', { name: 'Back to Dropcode' }).click()
  await expect(page.getByRole('tab', { name: 'Send' })).toBeVisible()
})

test('a receiver can report a file; the code is filled in for them', async ({ page }) => {
  const code = await sendFile(page)
  await page.goto(`/${code}`)
  await page.getByRole('link', { name: 'Report this file' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Report a file' })).toBeVisible()
  await expect(page.getByLabel('File code')).toHaveValue(code)
  const send = page.getByRole('button', { name: 'Send report' })
  await expect(send).toBeDisabled() // no reason picked yet

  await page.getByText('Scam or phishing').click()
  await page.getByLabel('Details (optional)').fill('asks for my bank login')
  await send.click()

  await expect(page.getByText('Thanks, we got your report')).toBeVisible()
  expect(backend.reports).toEqual([{ code, reason: 'SCAM', details: 'asks for my bank login' }])
  // a report never deletes the file by itself
  expect(backend.shares.has(code)).toBe(true)
})

/** What Chrome / Android fire when the app can be installed. */
async function browserOffersInstall(page: Page) {
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
    e.prompt = async () => {}
    e.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(e)
  })
}

test('offers to install the app on every visit; "not now" lasts for that visit', async ({ page, context }) => {
  await page.goto('/')
  await browserOffersInstall(page)
  const banner = page.getByRole('complementary', { name: 'Install Dropcode for quick access, always' })
  await expect(banner).toBeVisible({ timeout: 5000 })
  await expect(banner).toContainText('It opens in one tap')

  await banner.getByRole('button', { name: 'Not now' }).click()
  await expect(banner).toHaveCount(0)

  // same visit (reload in the same tab): stays closed
  await page.reload()
  await browserOffersInstall(page)
  await page.waitForTimeout(3000)
  await expect(page.getByRole('complementary', { name: 'Install Dropcode' })).toHaveCount(0)

  // a new visit (new tab): offered again
  const next = await context.newPage()
  await next.goto('/')
  await browserOffersInstall(next)
  await expect(next.getByRole('complementary', { name: 'Install Dropcode' })).toBeVisible({ timeout: 5000 })
})

test('never offered inside the installed app', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    window.matchMedia = (q: string) => (q.includes('standalone') ? ({ matches: true, media: q } as MediaQueryList) : real(q))
  })
  await page.goto('/')
  await browserOffersInstall(page)
  await page.waitForTimeout(3000)
  await expect(page.getByRole('complementary', { name: 'Install Dropcode' })).toHaveCount(0)
})

test('opening as an installed app is counted once per device', async ({ page }) => {
  await page.emulateMedia({ media: 'screen' })
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    window.matchMedia = (q: string) => (q.includes('standalone') ? ({ matches: true, media: q } as MediaQueryList) : real(q))
  })
  await page.goto('/')
  await expect.poll(() => backend.events).toEqual(['INSTALLED'])
  await page.reload()
  await page.waitForTimeout(1000)
  expect(backend.events).toEqual(['INSTALLED'])
})

test('downloads counter: buttons, typing, Arabic digits and the 1–30 range', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('file-input').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
  const field = page.getByRole('textbox', { name: 'Downloads allowed' })
  const fewer = page.getByRole('button', { name: 'Fewer downloads' })
  await expect(field).toHaveValue('1')
  await expect(fewer).toBeDisabled()

  await page.getByRole('button', { name: 'More downloads' }).click()
  await expect(field).toHaveValue('2')

  // Arabic digits are kept as 0-9
  await field.fill('١٢')
  await expect(field).toHaveValue('12')

  // out of range snaps back when leaving the field
  await field.fill('99')
  await field.blur()
  await expect(field).toHaveValue('30')
  await expect(page.getByRole('button', { name: 'More downloads' })).toBeDisabled()
  await field.fill('0')
  await field.blur()
  await expect(field).toHaveValue('1')
})

test('My files keeps the extension of a long name visible', async ({ page }) => {
  await page.goto('/')
  const long = 'a really long file name that goes on and on and would never fit on a phone screen at all.pdf'
  await page.getByTestId('file-input').setInputFiles({ name: long, mimeType: 'application/pdf', buffer: Buffer.from('x') })
  await page.getByRole('button', { name: 'Share file', exact: true }).click()
  await expect(page.getByTestId('share-code')).toBeVisible()
  const row = page.locator('#my-files li').first()
  await expect(row.getByTitle(long)).toBeVisible()
  await expect(row.getByText('.pdf', { exact: true })).toBeVisible()
  // nothing spills out sideways
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
