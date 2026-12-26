import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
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

async function fixture(t, { interval = 60000, stagingPassword, beforeMigrations } = {}) {
  const admin = new pg.Pool({ connectionString: database })
  const schema = 'checkout_' + randomBytes(10).toString('hex')
  await admin.query(`CREATE SCHEMA ${schema}`)
  const store = new CheckoutStore(
    new pg.Pool({ connectionString: database, options: '-c search_path=' + schema }),
  )
  const gateway = {
    initializations: 0,
    initializeOrder: async () => {
      gateway.initializations++
      return 'https://checkout.paystack.com/synthetic'
    },
    verifyOrder: async (reference) => goodTransaction(reference),
  }
  const servers = []
  async function start({ intakePaused = false, workerInterval = interval } = {}) {
    const server = createCheckoutServer({
      store,
      gateway,
      appUrl: 'http://localhost:5173',
      enabled: true,
      intakePaused,
      secretKey: secret,
      stagingPassword,
      workerInterval,
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    servers.push(server)
    return 'http://127.0.0.1:' + server.address().port
  }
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
  await beforeMigrations?.(store.pool)
  await store.migrate()
  await store.migrate()
  const base = await start()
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

test('staging form issues the existing secure cookie only for valid same-origin sign-in', async (t) => {
  const stagingPassword = randomBytes(32).toString('hex')
  const { base } = await fixture(t, { stagingPassword })
  const path = base + '/staging-sign-in'
  const form = await fetch(path)
  assert.equal(form.status, 200)
  assert.match(form.headers.get('content-type'), /^text\/html/)
  assert.match(form.headers.get('cache-control'), /no-store/)
  assert.equal(form.headers.get('x-robots-tag'), 'noindex')
  assert.match(form.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  const html = await form.text()
  assert.match(html, /<form method="post" action="\/staging-sign-in">/)
  assert.match(html, /type="password"/)
  assert.equal(html.includes(stagingPassword), false)

  const submit = (password, origin = 'http://localhost:5173') => fetch(path + '?next=https://example.invalid/', {
    method: 'POST',
    redirect: 'manual',
    headers: { origin },
    body: new URLSearchParams({ password }),
  })
  const crossOrigin = await submit(stagingPassword, 'https://example.invalid')
  assert.equal(crossOrigin.status, 403)
  assert.equal(crossOrigin.headers.get('set-cookie'), null)
  assert.equal((await submit('x'.repeat(8300))).status, 413)
  const invalid = await submit('invalid-staging-password')
  assert.equal(invalid.status, 401)
  assert.equal(invalid.headers.get('www-authenticate'), null)
  assert.equal(invalid.headers.get('set-cookie'), null)
  assert.equal((await invalid.text()).includes('invalid-staging-password'), false)

  const valid = await submit(stagingPassword)
  assert.equal(valid.status, 303)
  assert.equal(valid.headers.get('location'), '/checkout')
  const cookie = valid.headers.get('set-cookie')
  assert.match(cookie, /^__Host-acc-staging=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax$/)
  assert.equal((await fetch(base + '/api/checkout/config')).status, 401)
  assert.equal((await fetch(base + '/api/checkout/config', {
    headers: { cookie: cookie.split(';', 1)[0] },
  })).status, 200)

  for (let attempt = 0; attempt < 7; attempt++)
    assert.equal((await submit('wrong')).status, 401)
  const limited = await submit(stagingPassword)
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('set-cookie'), null)
  assert.equal(limited.headers.get('retry-after'), '60')
})

test('fixed server price, protected status, idempotent creation and interrupted-response recovery', async (t) => {
  const { base, request, create } = await fixture(t)
  assert.equal((await fetch(base + '/staging-sign-in')).status, 404)
  const session = await create()
  const duplicate = await request('/orders', { ...session, method: 'POST', body: buyer })
  assert.equal(duplicate.status, 200)
  assert.equal(duplicate.body.reference, session.reference)
  assert.equal(duplicate.body.amount, 750000)
  assert.equal(duplicate.body.mode, 'test')
  assert.equal(duplicate.body.accessStatus, 'NOT_CONFIGURED')
  assert.equal(duplicate.body.testFulfilmentStatus, 'NONE')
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

test('provider outage and pending are retryable; concurrent verification creates one TEST mapping', async (t) => {
  const { request, create, gateway, store, start } = await fixture(t)
  const session = await create()
  const path = '/orders/' + session.reference + '/verify'
  gateway.verifyOrder = async () => {
    throw new Error('synthetic outage')
  }
  assert.equal((await request(path, { ...session, method: 'POST' })).status, 503)
  assert.equal((await store.get(session.reference)).status, 'PENDING')
  gateway.verifyOrder = async (reference) => ({ ...goodTransaction(reference), status: 'pending' })
  const pending = await request(path, { ...session, method: 'POST' })
  assert.equal(pending.status, 202)
  assert.equal(pending.body.testFulfilmentStatus, 'NONE')
  gateway.verifyOrder = async (reference) => goodTransaction(reference)
  const second = await start()
  const results = await Promise.all(
    [undefined, second, undefined, second].map((baseUrl) =>
      request(path, { ...session, method: 'POST', baseUrl }),
    ),
  )
  assert.ok(
    results.every(
      (result) =>
        result.body.status === 'VERIFIED' &&
        result.body.accessStatus === 'NOT_CONFIGURED' &&
        result.body.testFulfilmentStatus === 'TEST_DELIVERY_READY',
    ),
  )
  const audit = await store.pool.query(
    "SELECT * FROM acc_checkout_audit WHERE reference=$1 AND action='verification.verified'",
    [session.reference],
  )
  assert.equal(audit.rowCount, 1)
  const mappings = await store.pool.query(
    `SELECT entitlement.id, entitlement.licence_class, copy.copy_id, copy.protection_version,
      copy.fulfilment_status, copy.regeneration_count FROM acc_checkout_test_entitlements entitlement
     JOIN acc_checkout_test_copies copy ON copy.entitlement_id=entitlement.id
     WHERE entitlement.reference=$1`,
    [session.reference],
  )
  assert.equal(mappings.rowCount, 1)
  assert.equal(mappings.rows[0].licence_class, 'L1-TEST')
  assert.match(mappings.rows[0].copy_id, /^TEST-ACC-C-[a-f0-9-]{36}$/)
  assert.equal(mappings.rows[0].protection_version, 'ACC-E1-PROT-v1.0')
  assert.equal(mappings.rows[0].fulfilment_status, 'GENERATED')
  assert.equal(mappings.rows[0].regeneration_count, 0)
  const resumed = await request('/attempts/' + session.attempt, session)
  assert.equal(resumed.body.testFulfilmentStatus, 'TEST_DELIVERY_READY')
  assert.equal(JSON.stringify(resumed.body).includes(mappings.rows[0].copy_id), false)
  assert.equal(JSON.stringify(resumed.body).includes(mappings.rows[0].id), false)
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
    const { request, create, gateway, store } = await fixture(t)
    const session = await create()
    gateway.verifyOrder = async (reference) => ({ ...goodTransaction(reference), [field]: value })
    const result = await request('/orders/' + session.reference + '/verify', {
      ...session,
      method: 'POST',
    })
    assert.equal(result.body.status, 'REJECTED')
    assert.equal(result.body.testFulfilmentStatus, 'NONE')
    const order = await store.get(session.reference)
    assert.equal(order.status, 'REJECTED')
    assert.equal(order.gateway_status, 'success')
    assert.equal(order.reason, 'transaction_mismatch')
    assert.equal(order.verified_at, null)
    assert.equal(order.transaction_id, null)
    const audit = await store.pool.query(
      'SELECT action, actor FROM acc_checkout_audit WHERE reference=$1 ORDER BY id',
      [session.reference],
    )
    assert.deepEqual(audit.rows, [
      { action: 'order.created', actor: 'buyer' },
      { action: 'verification.rejected', actor: 'buyer-session' },
    ])
    assert.equal((await store.pool.query('SELECT id FROM acc_checkout_test_entitlements')).rowCount, 0)
    assert.equal((await store.pool.query('SELECT copy_id FROM acc_checkout_test_copies')).rowCount, 0)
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

test('lookup without verification, a failed payment and an unknown reference create no TEST records', async (t) => {
  const { request, create, gateway, store } = await fixture(t)
  const session = await create()
  const path = '/orders/' + session.reference
  assert.equal((await request(path, session)).body.testFulfilmentStatus, 'NONE')
  gateway.verifyOrder = async (reference) => ({ ...goodTransaction(reference), status: 'failed' })
  const failed = await request(path + '/verify', { ...session, method: 'POST' })
  assert.equal(failed.body.status, 'FAILED')
  assert.equal(failed.body.testFulfilmentStatus, 'NONE')
  assert.equal(
    (await request('/orders/ACC-TEST-unknown/verify', { ...session, method: 'POST' })).status,
    404,
  )
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_test_entitlements')).rowCount, 0)
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_test_copies')).rowCount, 0)
})

test('D-05 signed unmapped TEST references log safe correlation and create no checkout records', async (t) => {
  const { request, store } = await fixture(t)
  const warn = t.mock.method(console, 'warn', () => {})
  const submit = (reference, valid = true) => {
    const raw = JSON.stringify({
      event: 'charge.success',
      data: { reference, domain: 'test', customer: { email: 'example@example.invalid' } },
    })
    const signature = createHmac('sha512', secret).update(raw).digest('hex')
    return request('/webhook', {
      method: 'POST',
      body: raw,
      headers: { 'x-paystack-signature': valid ? signature : '0'.repeat(128) },
    })
  }
  const reference = 'ACC-TEST-' + randomUUID()
  assert.equal((await submit(reference, false)).status, 401)
  assert.equal(warn.mock.callCount(), 0)
  const expected = { event: 'checkout.webhook.rejected', reason: 'unknown_order_reference' }
  const legacyReference = 'ACC_TEST_' + randomUUID()
  for (const candidate of [reference, legacyReference, 'example@example.invalid', undefined]) {
    assert.deepEqual(await submit(candidate), { status: 404, body: { error: 'Unknown order' } })
  }
  assert.deepEqual(
    warn.mock.calls.map(({ arguments: args }) => args.map((line) => JSON.parse(line))),
    [
      [{ ...expected, referenceFingerprint: createHash('sha256').update(reference).digest('hex') }],
      [{ ...expected, referenceFingerprint: createHash('sha256').update(legacyReference).digest('hex') }],
      [expected],
      [expected],
    ],
  )
  assert.equal((await store.pool.query('SELECT reference FROM acc_checkout_jobs')).rowCount, 0)
  assert.equal((await store.pool.query('SELECT id FROM acc_checkout_test_entitlements')).rowCount, 0)
  assert.equal((await store.pool.query('SELECT copy_id FROM acc_checkout_test_copies')).rowCount, 0)
})

test('copy-mapping failure rolls back verification and entitlement so the same order can recover', async (t) => {
  const { request, create, store } = await fixture(t)
  const session = await create()
  const path = '/orders/' + session.reference + '/verify'
  await store.pool.query('ALTER TABLE acc_checkout_test_copies ADD CONSTRAINT fixture_failure CHECK (false)')
  assert.equal((await request(path, { ...session, method: 'POST' })).status, 503)
  assert.equal((await store.get(session.reference)).status, 'PENDING')
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_test_entitlements')).rowCount, 0)
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_audit')).rowCount, 1)
  await store.pool.query('ALTER TABLE acc_checkout_test_copies DROP CONSTRAINT fixture_failure')
  const recovered = await request(path, { ...session, method: 'POST' })
  assert.equal(recovered.body.testFulfilmentStatus, 'TEST_DELIVERY_READY')
})

test('authenticated webhook replay and worker restart preserve one TEST mapping and no book access', async (t) => {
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
  assert.equal(result.body.testFulfilmentStatus, 'TEST_DELIVERY_READY')
  const replay = await request('/webhook', {
    method: 'POST',
    body: raw,
    headers: { 'x-paystack-signature': signature },
    baseUrl,
  })
  assert.equal(replay.status, 200)
  assert.deepEqual(
    (await store.pool.query('SELECT action FROM acc_checkout_audit ORDER BY id')).rows.map(
      ({ action }) => action,
    ),
    ['order.created', 'verification.verified', 'test_entitlement.created', 'test_copy.mapped'],
  )
})

test('D-09 acknowledged webhook survives shutdown before verification and replays the same mapping', async (t) => {
  const { request, create, store, gateway, start, servers } = await fixture(t, {
    interval: 2_147_483_647,
  })
  const { reference } = await create()
  let verifications = 0
  gateway.verifyOrder = async (requestedReference) => {
    verifications++
    return goodTransaction(requestedReference)
  }
  const raw = JSON.stringify({ event: 'charge.success', data: { reference, domain: 'test' } })
  const signature = createHmac('sha512', secret).update(raw).digest('hex')
  const webhook = { method: 'POST', body: raw, headers: { 'x-paystack-signature': signature } }
  const job = async () => (
    await store.pool.query('SELECT state, attempts FROM acc_checkout_jobs WHERE reference=$1', [reference])
  ).rows[0]
  const mappings = async () => (
    await store.pool.query(
      `SELECT entitlement.id, copy.copy_id FROM acc_checkout_test_entitlements entitlement
       JOIN acc_checkout_test_copies copy ON copy.entitlement_id=entitlement.id
       WHERE entitlement.reference=$1`,
      [reference],
    )
  ).rows

  assert.deepEqual(await request('/webhook', webhook), { status: 200, body: { accepted: true } })
  assert.deepEqual(await job(), { state: 'QUEUED', attempts: 0 })
  assert.equal((await store.get(reference)).status, 'PENDING')
  assert.deepEqual(await mappings(), [])
  await new Promise((resolve) => servers[0].close(resolve))
  assert.equal(verifications, 0)

  const baseUrl = await start({ workerInterval: 30 })
  const deadline = Date.now() + 4000
  while ((await job()).state !== 'COMPLETE' && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(await job(), { state: 'COMPLETE', attempts: 1 })
  assert.equal((await store.get(reference)).status, 'VERIFIED')
  const settledMappings = await mappings()
  assert.equal(settledMappings.length, 1)

  assert.deepEqual(await request('/webhook', { ...webhook, baseUrl }), {
    status: 200,
    body: { accepted: true },
  })
  assert.deepEqual(await job(), { state: 'COMPLETE', attempts: 1 })
  assert.deepEqual(await mappings(), settledMappings)
  assert.equal(verifications, 1)
})

test('intake pause blocks new payments while an existing TEST payment can settle', async (t) => {
  const { request, create, start, gateway } = await fixture(t)
  const session = await create()
  const baseUrl = await start({ intakePaused: true })
  const path = '/orders/' + session.reference
  const config = await request('/config', { baseUrl })
  assert.equal(config.body.enabled, true)
  assert.equal(config.body.acceptingOrders, false)
  assert.equal((await request('/health', { baseUrl })).body.acceptingOrders, false)
  const newAttempt = { ...session, attempt: randomUUID(), method: 'POST', body: buyer, baseUrl }
  assert.equal((await request('/orders', newAttempt)).status, 503)
  assert.equal((await request(path + '/initialize', { ...session, method: 'POST', baseUrl })).status, 503)
  assert.equal(gateway.initializations, 0)
  assert.equal((await request(path, { ...session, baseUrl })).body.status, 'PENDING')

  const raw = JSON.stringify({
    event: 'charge.success',
    data: { reference: session.reference, domain: 'test' },
  })
  const signature = createHmac('sha512', secret).update(raw).digest('hex')
  const webhook = await request('/webhook', {
    method: 'POST', body: raw, headers: { 'x-paystack-signature': signature }, baseUrl,
  })
  assert.equal(webhook.status, 200)
  const verified = await request(path + '/verify', { ...session, method: 'POST', baseUrl })
  assert.equal(verified.status, 200)
  assert.equal(verified.body.testFulfilmentStatus, 'TEST_DELIVERY_READY')
})

test('v2 preserves historical v1 verification and status without synthesizing historical records', async (t) => {
  const reference = 'ACC_TEST_legacy-reference'
  const session = { token: randomBytes(32).toString('base64url'), attempt: randomUUID() }
  const { request, store } = await fixture(t, {
    beforeMigrations: async (pool) => {
      await pool.query(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'))
      await pool.query(`CREATE TABLE acc_checkout_migrations (
        version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
      ); INSERT INTO acc_checkout_migrations(version) VALUES(1)`)
      await pool.query(
        `INSERT INTO acc_checkout_orders
         (reference,token_hash,idempotency_key,request_hash,product_code,buyer_name,buyer_email,
         amount,currency,mode,status,transaction_id,gateway_status,verified_at)
         VALUES($1,$2,$3,'historical','ACC-E1','Example','example@example.invalid',
         750000,'NGN','test','VERIFIED','historical','success','2026-01-01T12:00:00Z')`,
        [reference, createHash('sha256').update(session.token).digest('hex'), session.attempt],
      )
      await pool.query(
        `INSERT INTO acc_checkout_audit(reference,action,actor)
         VALUES($1,'verification.verified','webhook-worker')`,
        [reference],
      )
    },
  })
  const response = await request('/orders/' + reference + '/verify', { ...session, method: 'POST' })
  assert.equal(response.status, 200)
  assert.equal(response.body.status, 'VERIFIED')
  assert.equal(response.body.verifiedAt, '2026-01-01T12:00:00.000Z')
  assert.equal(response.body.testFulfilmentStatus, 'NONE')
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_audit')).rowCount, 1)
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_test_entitlements')).rowCount, 0)
  assert.equal((await store.pool.query('SELECT * FROM acc_checkout_test_copies')).rowCount, 0)
})

test('a late worker cannot finish a reclaimed lease and exhausted work receives a fresh budget', async (t) => {
  const { store, create } = await fixture(t)
  const { reference } = await create()
  await store.enqueue(reference)
  const stale = await store.takeJob()
  await store.pool.query(
    "UPDATE acc_checkout_jobs SET attempts=7, locked_until=now()-interval '1 second' WHERE reference=$1",
    [reference],
  )
  const current = await store.takeJob()
  assert.notEqual(current.lease_id, stale.lease_id)
  await store.finishJob(stale, false)
  await store.finishJob(current, true)
  const failed = await store.pool.query('SELECT state, attempts FROM acc_checkout_jobs WHERE reference=$1', [reference])
  assert.deepEqual(failed.rows, [{ state: 'FAILED', attempts: 8 }])
  await store.enqueue(reference)
  const retried = await store.takeJob()
  assert.equal(retried.attempts, 0)
  assert.equal(retried.reason, null)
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
