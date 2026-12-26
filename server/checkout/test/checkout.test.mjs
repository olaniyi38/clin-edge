import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import pg from 'pg'
import { CheckoutStore } from '../store.mjs'
import { createCheckoutServer } from '../app.mjs'
import { CheckoutGateway, validWebhook } from '../paystack.mjs'

const database = process.env.CHECKOUT_TEST_DATABASE_URL
if (!database || !new URL(database).pathname.endsWith('_test'))
  throw new Error('Set CHECKOUT_TEST_DATABASE_URL to a disposable database ending in _test')
const secret = 'synthetic-webhook-secret'
const buyer = { name: 'Example Buyer', email: 'buyer@example.invalid', productCode: 'ACC-E1' }
const goodTransaction = (reference) => ({
  reference,
  id: randomUUID(),
  amount: 750000,
  currency: 'NGN',
  status: 'success',
  domain: 'test',
})

async function fixture(t, { interval = 60000, stagingPassword } = {}) {
  const admin = new pg.Pool({ connectionString: database })
  const schema = 'checkout_' + randomBytes(10).toString('hex')
  await admin.query(`CREATE SCHEMA ${schema}`)
  const store = new CheckoutStore(
    new pg.Pool({ connectionString: database, options: '-c search_path=' + schema }),
  )
  await store.migrate()
  await store.migrate()
  const gateway = {
    initializations: 0,
    initializeOrder: async () => {
      gateway.initializations++
      return 'https://checkout.paystack.com/synthetic'
    },
    verifyOrder: async (reference) => goodTransaction(reference),
  }
  const servers = []
  async function start() {
    const server = createCheckoutServer({
      store,
      gateway,
      appUrl: 'http://localhost:5173',
      enabled: true,
      secretKey: secret,
      stagingPassword,
      workerInterval: interval,
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    servers.push(server)
    return 'http://127.0.0.1:' + server.address().port
  }
  const base = await start()
  t.after(async () => {
    await Promise.all(
      servers
        .filter((server) => server.listening)
        .map((server) => new Promise((resolve) => server.close(resolve))),
    )
    await store.close()
    await admin.query(`DROP SCHEMA ${schema} CASCADE`)
    await admin.end()
  })
  async function request(
    path,
    { method = 'GET', token, attempt, body, headers = {}, baseUrl = base } = {},
  ) {
    const response = await fetch(baseUrl + '/api/checkout' + path, {
      method,
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...(attempt ? { 'idempotency-key': attempt } : {}),
        ...headers,
      },
      ...(body ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    })
    return { status: response.status, body: await response.json() }
  }
  async function create() {
    const session = { token: randomBytes(32).toString('base64url'), attempt: randomUUID() }
    const result = await request('/orders', { ...session, method: 'POST', body: buyer })
    assert.equal(result.status, 201)
    return { ...session, reference: result.body.reference }
  }
  return { base, store, gateway, request, create, start, servers }
}

test('staging requires tester sign-in while the signed webhook and health check stay reachable', async (t) => {
  const stagingPassword = randomBytes(32).toString('hex')
  const { base, request } = await fixture(t, { stagingPassword })
  assert.equal((await request('/health')).status, 200)
  const denied = await fetch(base + '/api/checkout/config')
  assert.equal(denied.status, 401)
  assert.match(denied.headers.get('www-authenticate'), /^Basic /)
  assert.equal(denied.headers.get('x-robots-tag'), 'noindex')

  const login = await fetch(base + '/api/checkout/config', {
    headers: {
      authorization: 'Basic ' + Buffer.from('checkout:' + stagingPassword).toString('base64'),
    },
  })
  assert.equal(login.status, 200)
  const cookieHeader = login.headers.get('set-cookie')
  assert.match(cookieHeader, /^__Host-acc-staging=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax$/)
  const cookie = cookieHeader.split(';', 1)[0]
  const session = { token: randomBytes(32).toString('base64url'), attempt: randomUUID() }
  const orderDetails = { ...session, method: 'POST', body: buyer }
  assert.equal((await request('/orders', orderDetails)).status, 401)
  const order = await request('/orders', { ...orderDetails, headers: { cookie } })
  assert.equal(order.status, 201)
  assert.match(order.body.reference, /^ACC-TEST-[A-Za-z0-9-]+$/)

  const raw = JSON.stringify({
    event: 'charge.success',
    data: { reference: order.body.reference, domain: 'test' },
  })
  assert.equal((await request('/webhook', { method: 'POST', body: raw })).status, 401)
  const signature = createHmac('sha512', secret).update(raw).digest('hex')
  const webhook = await request('/webhook', {
    method: 'POST',
    body: raw,
    headers: { 'x-paystack-signature': signature },
  })
  assert.equal(webhook.status, 200)
  assert.equal(webhook.body.accepted, true)
})

test('fixed server price, protected status, idempotent creation and interrupted-response recovery', async (t) => {
  const { request, create } = await fixture(t)
  const session = await create()
  const duplicate = await request('/orders', { ...session, method: 'POST', body: buyer })
  assert.equal(duplicate.status, 200)
  assert.equal(duplicate.body.reference, session.reference)
  assert.equal(duplicate.body.amount, 750000)
  assert.equal(duplicate.body.mode, 'test')
  assert.equal(duplicate.body.accessStatus, 'NOT_CONFIGURED')
  for (const key of ['buyer_email', 'buyer_name', 'token_hash', 'authorization_url'])
    assert.equal(key in duplicate.body, false)
  assert.equal(
    (await request('/orders', { ...session, method: 'POST', body: { ...buyer, amount: 1 } }))
      .status,
    400,
  )
  assert.equal(
    (
      await request('/orders', {
        ...session,
        method: 'POST',
        body: { ...buyer, name: 'Different' },
      })
    ).status,
    409,
  )
  assert.equal((await request('/orders/' + session.reference)).status, 401)
  assert.equal(
    (
      await request('/orders/' + session.reference, {
        token: randomBytes(32).toString('base64url'),
      })
    ).status,
    404,
  )
  assert.equal(
    (await request('/attempts/' + session.attempt, session)).body.reference,
    session.reference,
  )
  assert.equal(
    (
      await request('/orders', {
        ...session,
        method: 'POST',
        body: buyer,
        headers: { origin: 'https://untrusted.invalid' },
      })
    ).status,
    403,
  )
})

test('concurrent initialization on separate workers reuses the same hosted checkout', async (t) => {
  const { request, create, gateway, start, store } = await fixture(t)
  const session = await create()
  const second = await start()
  const results = await Promise.all(
    [undefined, second, second].map((baseUrl) =>
      request('/orders/' + session.reference + '/initialize', {
        ...session,
        method: 'POST',
        baseUrl,
      }),
    ),
  )
  assert.ok(
    results.every(
      (result) =>
        result.status === 200 &&
        result.body.authorizationUrl === 'https://checkout.paystack.com/synthetic',
    ),
  )
  assert.equal(gateway.initializations, 1)
  assert.equal((await store.get(session.reference)).status, 'CHECKOUT_READY')
})

test('provider outage and pending are retryable on the same order; verification is authoritative and replay-safe', async (t) => {
  const { request, create, gateway, store } = await fixture(t)
  const session = await create()
  const path = '/orders/' + session.reference + '/verify'
  gateway.verifyOrder = async () => {
    throw new Error('synthetic outage')
  }
  assert.equal((await request(path, { ...session, method: 'POST' })).status, 503)
  assert.equal((await store.get(session.reference)).status, 'PENDING')
  gateway.verifyOrder = async (reference) => ({ ...goodTransaction(reference), status: 'pending' })
  assert.equal((await request(path, { ...session, method: 'POST' })).status, 202)
  gateway.verifyOrder = async (reference) => goodTransaction(reference)
  const results = await Promise.all(
    Array.from({ length: 4 }, () => request(path, { ...session, method: 'POST' })),
  )
  assert.ok(
    results.every(
      (result) =>
        result.body.status === 'VERIFIED' && result.body.accessStatus === 'NOT_CONFIGURED',
    ),
  )
  const audit = await store.pool.query(
    "SELECT * FROM acc_checkout_audit WHERE reference=$1 AND action='verification.verified'",
    [session.reference],
  )
  assert.equal(audit.rowCount, 1)
  assert.equal(
    (await request('/orders/' + session.reference + '/initialize', { ...session, method: 'POST' }))
      .status,
    409,
  )
})

for (const [field, value] of [
  ['reference', 'other'],
  ['amount', 1],
  ['currency', 'USD'],
  ['domain', 'live'],
  ['id', ''],
]) {
  test('rejects successful provider result with mismatched ' + field, async (t) => {
    const { request, create, gateway } = await fixture(t)
    const session = await create()
    gateway.verifyOrder = async (reference) => ({ ...goodTransaction(reference), [field]: value })
    assert.equal(
      (await request('/orders/' + session.reference + '/verify', { ...session, method: 'POST' }))
        .body.status,
      'REJECTED',
    )
  })
}

test('a provider transaction cannot verify two orders concurrently', async (t) => {
  const { store, create } = await fixture(t)
  const sessions = await Promise.all([create(), create()])
  const orders = await Promise.all(
    sessions.map((session) =>
      store.recordResult(
        session.reference,
        { ...goodTransaction(session.reference), id: 'same-transaction' },
        'test',
      ),
    ),
  )
  assert.deepEqual(orders.map((order) => order.status).sort(), ['REJECTED', 'VERIFIED'])
})

test('authenticated webhooks enqueue durably, survive worker restart and never grant access', async (t) => {
  const { request, create, store, start, servers } = await fixture(t, { interval: 30 })
  const session = await create()
  await new Promise((resolve) => servers[0].close(resolve))
  await store.enqueue(session.reference)
  const leased = await store.takeJob()
  assert.equal(leased.reference, session.reference)
  await store.pool.query("UPDATE acc_checkout_jobs SET locked_until=now()-interval '1 second'")
  const baseUrl = await start()
  const raw = JSON.stringify({
    event: 'charge.success',
    data: { reference: session.reference, domain: 'test' },
  })
  assert.equal((await request('/webhook', { method: 'POST', body: raw, baseUrl })).status, 401)
  const signature = createHmac('sha512', secret).update(raw).digest('hex')
  assert.equal(
    (
      await request('/webhook', {
        method: 'POST',
        body: raw,
        headers: { 'x-paystack-signature': signature },
        baseUrl,
      })
    ).status,
    200,
  )
  const deadline = Date.now() + 4000
  while ((await store.get(session.reference)).status !== 'VERIFIED' && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal((await store.get(session.reference)).status, 'VERIFIED')
  const result = await request('/orders/' + session.reference, { ...session, baseUrl })
  assert.equal(result.body.accessStatus, 'NOT_CONFIGURED')
})

test('timestamped webhook signatures reject stale, malformed and downgrade attempts', () => {
  const raw = Buffer.from('{"event":"charge.success"}')
  const signingSecret = 'whsec_synthetic'
  const timestamp = 10000
  const digest = createHmac('sha512', signingSecret)
    .update(timestamp + '.')
    .update(raw)
    .digest('hex')
  const header = `t=${timestamp},v1=whk_synthetic:${digest}`
  assert.equal(
    validWebhook(
      raw,
      { 'paystack-signature': header },
      { secretKey: secret, signingSecret },
      timestamp,
    ),
    true,
  )
  assert.equal(
    validWebhook(
      raw,
      { 'paystack-signature': header },
      { secretKey: secret, signingSecret },
      timestamp + 301,
    ),
    false,
  )
  const legacy = createHmac('sha512', secret).update(raw).digest('hex')
  assert.equal(validWebhook(raw, { 'x-paystack-signature': legacy }, { secretKey: secret, signingSecret }, timestamp), false)
  assert.equal(
    validWebhook(
      raw,
      { 'paystack-signature': 'invalid', 'x-paystack-signature': legacy },
      { secretKey: secret, signingSecret },
      timestamp,
    ),
    false,
  )
  assert.equal(
    validWebhook(raw, { 'paystack-signature': header }, { secretKey: secret }, timestamp),
    false,
  )
})

test('adapter rejects LIVE credentials and unsafe hosted destinations', async () => {
  assert.throws(() => new CheckoutGateway({ secretKey: 'invalid', sandboxOptIn: true }))
  const gateway = new CheckoutGateway({
    secretKey: ['sk', 'test', 'synthetic'].join('_'),
    sandboxOptIn: true,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        status: true,
        data: { reference: 'ACC-TEST-example', authorization_url: 'https://untrusted.invalid' },
      }),
    }),
  })
  await assert.rejects(() =>
    gateway.initializeOrder(
      { reference: 'ACC-TEST-example', buyer_email: buyer.email, amount: 750000, currency: 'NGN' },
      'https://example.invalid/checkout',
    ),
  )
})
