import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/checkout/config', route => route.fulfill({ json: { enabled: false, mode: 'test', product: { code: 'ACC-E1', amount: 750000, currency: 'NGN' } } }))
})

async function captureEmailDrafts(page: Page) {
  await page.addInitScript(() => {
    const drafts: string[] = []
    Object.defineProperty(window, '__emailDrafts', { value: drafts })
    window.open = (url) => { drafts.push(String(url)); return null }
  })
}

const accPath = '/intellectual-assets/art-of-clinical-conversations'
const accPurchaseLabel = 'Get ACC for ₦7,500'
const mobileWidths = [360, 390, 430]
const checkedWidths = [360, 390, 430, 768, 1024, 1440]

test('capability and evidence distinguish development, engagement and evidence maturity', async ({ page }) => {
  const method = ['Define', 'Develop', 'Audit', 'Review', 'Validate', 'Improve']
  for (const path of ['/capability-solutions', '/evidence']) {
    await page.goto(path)
    const steps = page.getByRole('list', { name: 'Capability development method' })
    await expect(steps.getByRole('heading', { level: 3 })).toHaveText(method)
    await expect(steps.getByText('Intended output:', { exact: true })).toHaveCount(6)
    for (const width of checkedWidths) {
      await page.setViewportSize({ width, height: 900 })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(overflow, `${path} overflow at ${width}px`).toBe(false)
    }
  }
  await expect(page.locator('dl dt')).toHaveText(['Original', 'Reviewed', 'Piloted', 'Validated', 'Commercially proven'])
  await expect(page.getByRole('cell', { name: 'In development and validation', exact: true })).toHaveCount(2)
  await expect(page.getByText('No independent effectiveness, sales or prescription outcome claim.')).toBeVisible()
  await page.goto('/capability-solutions')
  await expect(page.getByRole('list', { name: 'Prospective engagement sequence' }).getByRole('heading')).toHaveText(['Discovery', 'Scope', 'Evidence review', 'Solution design', 'Delivery', 'Evaluation'])
  await page.getByRole('link', { name: 'Explore the evidence approach' }).click()
  await expect(page).toHaveURL(/\/evidence#evidence-approach$/)
  await expect(page.getByRole('heading', { name: 'From development to supporting evidence' })).toBeInViewport()
  await page.goto('/capability-solutions')
  await page.getByRole('link', { name: 'Discuss Your Capability Needs', exact: true }).click()
  await expect(page.getByLabel('Interest category')).toHaveValue('organisation')
  await expect(page.getByRole('button', { name: 'Open email draft' })).toBeVisible()
})

test('public routes keep their page content, shared navigation and capability destinations', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const routes = [
    ['/', 'Advancing the people and systems behind pharmaceutical commercial excellence.'],
    ['/about/', 'Evolve beyond the limits of capability.'],
    ['/capability-solutions', 'Practical capability for pharmaceutical work.'],
    ['/capability-solutions/psr-capability-system', 'Building an architecture for professional capability.'],
    ['/intellectual-assets', 'Tools for capability, at different stages of development.'],
    ['/intellectual-assets/esesa', 'A developmental self-assessment in expert review.'],
    [accPath, 'The Art of Clinical Conversations'],
    ['/research-insights', 'Useful insight begins with traceable evidence.'],
    ['/research-insights/unpublished-article', 'Article not available'],
    ['/evidence', 'Readiness is not the same as validation.'],
    ['/contact?interest=organisation', 'Start with the question you need answered.'],
    ['/checkout?status=pending', 'Review your ACC digital edition.'],
    ['/privacy', 'Privacy information'],
    ['/terms', 'Terms of use'],
    ['/licence', 'ACC digital edition licence'],
    ['/accessibility', 'Accessibility'],
    ['/missing-page', 'This page is not here.'],
  ]
  for (const [path, heading] of routes) {
    await page.goto(path)
    await expect(page.getByRole('main')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    await expect(page.getByRole('navigation', { name: 'Main navigation', exact: true })).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeVisible()
    if (['/', '/capability-solutions', '/intellectual-assets'].includes(path)) {
      await expect(page.locator('.ecosystem-list .ecosystem-row')).toHaveCount(4)
      await expect(page.locator('.ecosystem-row').filter({ hasText: 'The Art of Clinical Conversations' })).toHaveAttribute('href', accPath)
    }
    if (path.startsWith('/contact')) {
      await expect(page.getByLabel('Interest category')).toHaveValue('organisation')
    }
  }
  expect(errors).toEqual([])
})

test('ACC marketing map preserves numbered sections and routes to checkout preparation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(accPath)
  const entries = await page.locator('main.acc-page p.eyebrow').allTextContents()
  const numbered = entries.map((entry) => entry.match(/^(\d{2}) ·/)?.[1]).filter(Boolean)
  expect(numbered).toEqual(Array.from({ length: 14 }, (_, index) => String(index + 1).padStart(2, '0')))
  await expect(page.getByText('T.R.A.C.™', { exact: true })).toBeVisible()
  await expect(page.getByRole('list', { name: 'ACC learning pathway' }).locator('li')).toHaveText(['Physician', 'Discovery', 'Need', 'Evidence', 'Value', 'Next Step'])
  await expect(page.getByText('When information is everywhere, your professional value must go deeper.', { exact: true })).toBeVisible()
  await expect(page.locator('#inside').getByRole('link', { name: accPurchaseLabel, exact: true })).toHaveAttribute('href', '#offer')
  const closingAction = page.locator('.acc-final')
  await expect(closingAction.getByRole('link', { name: accPurchaseLabel, exact: true })).toHaveAttribute('href', '#offer')
  await expect(closingAction.getByRole('link', { name: 'Preview ACC', exact: true })).toHaveAttribute('href', '#inside')
  await expect(closingAction.getByRole('link', { name: 'Get Purchase Support', exact: true })).toHaveAttribute('href', '/contact?interest=acc-support')
  await expect(page.locator('#offer').getByRole('link', { name: accPurchaseLabel, exact: true })).toHaveAttribute('href', '/checkout')
  await expect(page.locator('#offer').getByText(/Purchases are not open yet/)).toBeVisible()
})

test('desktop and mobile layouts do not overflow at supported widths', async ({ page }) => {
  await page.goto(accPath)
  for (const width of checkedWidths) {
    await page.setViewportSize({ width, height: 900 })
    const dimensions = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
    }))
    expect(dimensions.documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewportWidth)
  }
  for (const width of mobileWidths) {
    await page.setViewportSize({ width, height: 844 })
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused()
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeHidden()
  }
})

test('200% zoom simulation remains usable and reduced-motion styles are respected', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(accPath)
  await page.evaluate(() => { document.documentElement.style.zoom = '200%' })
  const zoomed = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  }))
  expect(zoomed.documentWidth).toBeLessThanOrEqual(zoomed.viewportWidth)
  await page.evaluate(() => { document.documentElement.style.zoom = '' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  const transition = await page.locator('.mobile-nav').evaluate((element) => getComputedStyle(element).transitionDuration.split(',').map((value) => Number.parseFloat(value)))
  expect(transition.every((seconds) => seconds <= 0.001)).toBe(true)
})

test('FAQ disclosure, keyboard navigation, and current-page semantics work', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(accPath)
  const navigation = page.getByRole('navigation', { name: 'Main navigation', exact: true })
  await expect(navigation.getByRole('link', { name: 'Intellectual assets' })).toHaveAttribute('aria-current', 'page')
  await expect(navigation.getByRole('link', { name: 'Research and Insights' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  const question = page.getByText('Is there a print or hardcover edition?')
  await question.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('No. This is a digital edition only. No physical or hardcover edition is currently available.')).toBeVisible()
})

test('contact form validates before opening an accurately encoded email draft', async ({ page }) => {
  await captureEmailDrafts(page)
  await page.goto('/contact?interest=research')
  await page.getByRole('button', { name: 'Open email draft' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('alert')).toBeFocused()
  await page.getByRole('link', { name: 'Tell us what you need help with.' }).click()
  await expect(page.getByLabel('What do you need help with?')).toBeFocused()
  await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel('Name').fill('Example Person')
  await page.getByLabel('Role').fill('Example role')
  await page.getByLabel('Email', { exact: true }).fill('example@example.invalid')
  await page.getByLabel('What do you need help with?').fill('Explore team learning & research.\nβ?bcc=unexpected@example.invalid')
  await page.getByLabel('Preferred timing').selectOption('exploring')
  await page.getByLabel('Phone (optional)').fill('123')
  await page.getByLabel('I understand I need to review and send this enquiry in my email app.').check()
  await page.getByRole('button', { name: 'Open email draft' }).click()
  expect(await page.evaluate(() => (window as unknown as { __emailDrafts: string[] }).__emailDrafts)).toEqual([])
  await expect(page.getByLabel('Phone (optional)')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('status')).toHaveCount(0)
  await page.getByLabel('Phone (optional)').fill('+234 800 123 4567')
  await page.getByRole('button', { name: 'Open email draft' }).click()
  await expect(page.getByRole('status')).toContainText('Nothing has been sent by this website.')
  const drafts = await page.evaluate(() => (window as unknown as { __emailDrafts: string[] }).__emailDrafts)
  expect(drafts).toHaveLength(1)
  const email = new URL(drafts[0])
  expect(email.protocol).toBe('mailto:')
  expect(email.pathname).toBe('delealao.chcl@gmail.com')
  expect(email.searchParams.get('subject')).toBe('The Edge Academy enquiry: Research and Insights')
  expect(email.searchParams.get('body')).toContain('Contact email: example@example.invalid')
  expect(email.searchParams.get('body')).toContain('Phone: +234 800 123 4567')
  expect(email.searchParams.get('body')).toContain('Explore team learning & research.\nβ?bcc=unexpected@example.invalid')
  expect(email.searchParams.get('bcc')).toBeNull()
  await expect(page.getByLabel('Email draft', { exact: true })).toHaveValue(/To: delealao.chcl@gmail.com/)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { Object.defineProperty(window, '__copiedDraft', { configurable: true, value: text }) } } })
  })
  await page.getByRole('button', { name: 'Copy email draft' }).click()
  await expect(page.getByText('Draft copied. Paste it into a new email and send it to the address shown.')).toBeVisible()
  const copiedDraft = await page.evaluate(() => (window as unknown as { __copiedDraft: string }).__copiedDraft)
  expect(copiedDraft.replace(/\r\n/g, '\n')).toBe(await page.getByLabel('Email draft', { exact: true }).inputValue())
})

test('unknown enquiry interests require a valid choice and optional contact fields can stay blank', async ({ page }) => {
  await captureEmailDrafts(page)
  const submissions: string[] = []
  page.on('request', request => { if (request.method() === 'POST') submissions.push(request.url()) })
  await page.goto('/contact?interest=unknown')
  await expect(page.getByLabel('Interest category')).toHaveValue('')
  await page.getByLabel('Name').fill('Example Person')
  await page.getByLabel('Role').fill('Example role')
  await page.getByLabel('Email', { exact: true }).fill('example@example.invalid')
  await page.getByLabel('What do you need help with?').fill('    ')
  await page.getByLabel('Preferred timing').selectOption('exploring')
  await page.getByLabel('I understand I need to review and send this enquiry in my email app.').check()
  await page.getByRole('button', { name: 'Open email draft' }).click()
  await expect(page.getByLabel('Interest category')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('What do you need help with?')).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel('Interest category').selectOption('research')
  await page.getByLabel('What do you need help with?').fill('Discuss research collaboration.')
  await page.getByRole('button', { name: 'Open email draft' }).click()
  await expect(page.getByRole('status')).toContainText('Nothing has been sent by this website.')
  await expect(page.getByText('Thank you for your enquiry. We’ll get back to you.', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('link', { name: 'delealao.chcl@gmail.com' })).toHaveAttribute('href', 'mailto:delealao.chcl@gmail.com')
  expect(submissions).toEqual([])
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Unavailable') } } }) })
  await page.getByRole('button', { name: 'Copy email draft' }).click()
  await expect(page.getByText('Copy was unavailable. The draft is selected so you can copy it manually.')).toBeVisible()
  await expect(page.getByLabel('Email draft', { exact: true })).toBeFocused()
  await page.getByLabel('What do you need help with?').fill('Updated enquiry')
  await expect(page.getByLabel('Email draft', { exact: true })).toHaveCount(0)
})

test('footer accordions support keyboard use while contact and legal links stay available', async ({ page }) => {
  await page.goto('/contact')
  const footer = page.getByRole('contentinfo')
  for (const width of checkedWidths) {
    await page.setViewportSize({ width, height: 900 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflow, `contact/footer overflow at ${width}px`).toBe(false)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(footer.getByRole('link', { name: 'delealao.chcl@gmail.com' })).toBeVisible()
  await expect(footer.getByRole('navigation', { name: 'Legal information' }).getByRole('link')).toHaveCount(4)
  await expect(footer.getByRole('link', { name: 'Privacy', exact: true })).toBeVisible()
  const organisation = footer.locator('summary').filter({ hasText: 'Organisation' })
  await organisation.focus()
  await page.keyboard.press('Enter')
  await expect(footer.getByRole('link', { name: 'About', exact: true })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(footer.getByRole('link', { name: 'About', exact: true })).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(organisation).toBeHidden()
  await expect(footer.getByRole('link', { name: 'About', exact: true })).toBeVisible()
  await expect(footer.getByRole('link', { name: 'Evidence', exact: true })).toBeVisible()
})

test('product funnel reaches a local checkout review without creating a payment or order', async ({ page }) => {
  const submissions: string[] = []
  page.on('request', request => { if (request.method() === 'POST') submissions.push(request.url()) })
  await page.goto('/')
  await page.locator('.hero').getByRole('link', { name: 'Explore the ACC digital edition', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(accPath + '$'))
  await page.locator('#offer').getByRole('link', { name: accPurchaseLabel, exact: true }).click()
  await expect(page).toHaveURL(/\/checkout$/)
  await expect(page.getByRole('heading', { name: 'Review your ACC digital edition.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Checkout unavailable' })).toBeDisabled()
  await page.getByRole('button', { name: 'Review details' }).click()
  await expect(page.getByRole('alert')).toBeFocused()
  await page.getByRole('link', { name: 'Enter your name.', exact: true }).click()
  await expect(page.getByLabel('Full name')).toBeFocused()
  await page.getByLabel('Full name').fill('Example Buyer')
  await page.getByLabel('Email address').fill('invalid')
  await page.getByRole('button', { name: 'Review details' }).click()
  await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel('Email address').fill('buyer@example.invalid')
  await page.getByRole('button', { name: 'Review details' }).click()
  await expect(page.getByRole('status')).toContainText('No order or payment has been created by this review.')
  await expect(page.getByRole('status')).toContainText('buyer@example.invalid')
  for (const width of checkedWidths) {
    await page.setViewportSize({ width, height: 900 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflow, `checkout overflow at ${width}px`).toBe(false)
  }
  await page.getByLabel('Full name').fill('Edited Buyer')
  await expect(page.getByRole('status')).toHaveCount(0)
  await page.reload()
  await expect(page.getByLabel('Full name')).toHaveValue('')
  await expect(page.getByLabel('Email address')).toHaveValue('')
  expect(submissions).toEqual([])
})

test('browser return statuses are informational only and never confirm access', async ({ page }) => {
  const statuses = ['success', 'pending', 'failed', 'cancelled']
  for (const status of statuses) {
    await page.goto(`/checkout?status=${status}`)
    await expect(page.getByRole('status')).toContainText(/not verified|pending|failed|cancelled/i)
    await expect(page.getByRole('button', { name: 'Checkout unavailable' })).toBeDisabled()
    await expect(page.locator('input, form')).toHaveCount(0)
    await expect(page.getByText(/no entitlement or content access is created here|no purchase or access is confirmed/i)).toBeVisible()
  }
})
