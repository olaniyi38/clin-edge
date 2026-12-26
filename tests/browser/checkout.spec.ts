import { expect, test } from '@playwright/test'

const config = {
  enabled: true,
  mode: 'test',
  product: { code: 'ACC-E1', amount: 750000, currency: 'NGN' },
}
const pending = {
  reference: 'ACC-TEST-browser-example',
  status: 'PENDING',
  amount: 750000,
  currency: 'NGN',
  mode: 'test',
  accessStatus: 'NOT_CONFIGURED',
}

test('TEST checkout sends buyer details without a browser price and recovers verified payment after return', async ({
  page,
}) => {
  const submissions: {
    path: string
    body: unknown
    token: string | undefined
    attempt: string | undefined
  }[] = []
  await page.route('**/api/checkout/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/config')) return route.fulfill({ json: config })
    if (request.method() === 'POST')
      submissions.push({
        path,
        body: request.postDataJSON(),
        token: request.headers().authorization,
        attempt: request.headers()['idempotency-key'],
      })
    if (path.endsWith('/initialize'))
      return route.fulfill({
        json: { authorizationUrl: 'https://checkout.paystack.com/browser-test', order: pending },
      })
    if (path.endsWith('/verify')) return route.fulfill({ json: { ...pending, status: 'VERIFIED' } })
    return route.fulfill({ json: pending })
  })
  await page.route('https://checkout.paystack.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Hosted TEST payment fixture</h1>' }),
  )
  await page.goto('/checkout')
  await expect(page.getByRole('button', { name: 'Continue to Paystack TEST' })).toBeDisabled()
  await page.getByLabel('Full name').fill('Example Buyer')
  await page.getByLabel('Email address').fill('buyer@example.invalid')
  await page.getByRole('button', { name: 'Review details' }).click()
  expect(submissions).toHaveLength(0)
  const saved = page.waitForRequest('**/api/checkout/orders')
  await page.getByRole('button', { name: 'Continue to Paystack TEST' }).click()
  await saved
  await expect(page).toHaveURL('https://checkout.paystack.com/browser-test')
  expect(submissions[0].body).toEqual({
    name: 'Example Buyer',
    email: 'buyer@example.invalid',
    productCode: 'ACC-E1',
  })
  expect(submissions[0].token).toMatch(/^Bearer [A-Za-z0-9_-]{43}$/)
  await page.goto('/checkout?reference=' + pending.reference)
  await expect(
    page.getByText('TEST payment verified by the server.', { exact: false }),
  ).toBeVisible()
  await expect(page.getByText('no book has been delivered.', { exact: false })).toBeVisible()
  const session = await page.evaluate(() => sessionStorage.getItem('edge-acc-test-checkout'))
  expect(session).not.toContain('buyer@example.invalid')
  expect(session).not.toContain('Example Buyer')
  expect(submissions.filter((request) => request.path.endsWith('/orders'))).toHaveLength(1)
  expect(
    submissions.every(
      (request) =>
        request.token === submissions[0].token && request.attempt === submissions[0].attempt,
    ),
  ).toBe(true)
  await page.reload()
  await expect(
    page.getByText('TEST payment verified by the server.', { exact: false }),
  ).toBeVisible()
})

test('forged return cannot verify payment without checkout credentials', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/checkout/**', (route) => {
    calls.push(new URL(route.request().url()).pathname)
    return route.fulfill({ json: config })
  })
  await page.goto('/checkout?reference=ACC-TEST-forged&status=success')
  await expect(
    page.getByText('This return URL cannot prove payment.', { exact: false }),
  ).toBeVisible()
  await expect(page.locator('form')).toHaveCount(0)
  expect(calls.every((path) => path.endsWith('/config'))).toBe(true)
})

test('an interrupted initialization retries the original order and browser attempt', async ({
  page,
}) => {
  let creations = 0
  let initializations = 0
  await page.route('**/api/checkout/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/config')) return route.fulfill({ json: config })
    if (path.endsWith('/orders')) {
      creations++
      return route.fulfill({ json: pending })
    }
    if (path.endsWith('/initialize')) {
      initializations++
      return route.fulfill({ status: 503, json: { error: 'Unavailable' } })
    }
    return route.fulfill({ json: pending })
  })
  await page.goto('/checkout')
  await page.getByLabel('Full name').fill('Example Buyer')
  await page.getByLabel('Email address').fill('buyer@example.invalid')
  await page.getByRole('button', { name: 'Review details' }).click()
  await page.getByRole('button', { name: 'Continue to Paystack TEST' }).click()
  await expect(page.getByRole('alert')).toContainText('Retry the same attempt')
  const session = await page.evaluate(() => sessionStorage.getItem('edge-acc-test-checkout'))
  await page.reload()
  await page.getByRole('button', { name: 'Continue TEST payment' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(creations).toBe(1)
  expect(initializations).toBe(2)
  expect(await page.evaluate(() => sessionStorage.getItem('edge-acc-test-checkout'))).toBe(session)
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false)
  }
})
