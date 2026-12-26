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
const savedSession = {
  token: 'A'.repeat(43),
  attempt: 'browser-test-attempt',
  reference: pending.reference,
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

test('only a verified order reports a TEST entitlement and protected access remains unavailable', async ({
  page,
}) => {
  await page.addInitScript((session) => {
    sessionStorage.setItem('edge-acc-test-checkout', JSON.stringify(session))
  }, savedSession)
  let orderStatus = 'PENDING'
  await page.route('**/api/checkout/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({
      json: path.endsWith('/config')
        ? config
        : { ...pending, status: orderStatus, testFulfilmentStatus: 'TEST_DELIVERY_READY' },
    })
  })

  await page.goto('/checkout?reference=' + pending.reference)
  await expect(page.getByRole('alert')).toContainText('Could not restore checkout.')
  await expect(page.getByText('Your TEST entitlement is ready.', { exact: false })).toHaveCount(0)

  orderStatus = 'VERIFIED'
  await page.reload()
  await expect(page.getByText('Reference: ' + pending.reference, { exact: true })).toBeVisible()
  await expect(
    page.getByText(
      'TEST payment verified by the server. Your TEST entitlement is ready. Protected book access is unavailable in this environment.',
      { exact: true },
    ),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('paused TEST checkout lets a buyer check a saved order while new payments stay disabled', async ({
  page,
}) => {
  const orderPath = '/api/checkout/orders/' + pending.reference
  const verificationPath = orderPath + '/verify'
  const submissions: string[] = []
  await page.addInitScript((session) => {
    sessionStorage.setItem('edge-acc-test-checkout', JSON.stringify(session))
  }, savedSession)
  await page.route('**/api/checkout/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'POST') submissions.push(path)
    if (path.endsWith('/config'))
      return route.fulfill({ json: { ...config, acceptingOrders: false } })
    if (path === orderPath && request.method() === 'GET')
      return route.fulfill({ json: { ...pending, status: 'CHECKOUT_READY' } })
    if (path === verificationPath && request.method() === 'POST')
      return route.fulfill({ json: { ...pending, status: 'VERIFIED' } })
    return route.fulfill({ status: 501, json: { error: 'Unexpected checkout request' } })
  })

  await page.goto('/checkout')
  const checkout = page.getByRole('region', { name: 'Paystack TEST checkout' })
  await expect(checkout.getByText('New TEST payments are paused.', { exact: false })).toBeVisible()
  await expect(checkout.getByText('Reference: ' + pending.reference, { exact: true })).toBeVisible()
  const continuePayment = checkout.getByRole('button', { name: 'Continue TEST payment' })
  await expect(continuePayment).toBeDisabled()
  await expect(checkout.getByRole('button', { name: 'Start a different TEST attempt' })).toHaveCount(0)
  expect(submissions).toEqual([])

  await checkout.getByRole('button', { name: 'Check payment status' }).click()
  await expect(checkout.getByText('TEST payment verified by the server.', { exact: false })).toBeVisible()
  await expect(continuePayment).toBeDisabled()
  expect(submissions).toEqual([verificationPath])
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
