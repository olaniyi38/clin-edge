import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAccTestServer } from '../app.mjs'
import { TestLedger } from '../store.mjs'
import { PaystackTestAdapter } from '../paystack.mjs'

const SECRET = 'local-fixture-secret-not-a-provider-key'
const OPERATOR = 'local-operator-fixture-token'
const OPERATOR_HASH = createHash('sha256').update(OPERATOR).digest('hex')
let verificationResult
let verificationCalls

const mockVerifier = {
  async verifyTransaction(reference) {
    verificationCalls += 1
    if (verificationResult instanceof Error) throw verificationResult
    return { ...verificationResult, reference: verificationResult.reference ?? reference }
  },
}

async function withServer(run, { checkoutAdapter = null, verifier = mockVerifier, approvedSourceChecksum, sourceRightsApproved = false } = {}) {
  verificationResult = { id: 'mock_txn_001', status: 'success', amount: 12500, currency: 'NGN' }
  verificationCalls = 0
  const directory = mkdtempSync(join(tmpdir(), 'acc-test-'))
  const testLedger = new TestLedger({ directory })
  const testServer = createAccTestServer({ ledger: testLedger, verifier, checkoutAdapter, webhookSecret: SECRET, operatorTokenHash: OPERATOR_HASH, approvedSourceChecksum, sourceRightsApproved })
  await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${testServer.address().port}`
  try {
    await run({ origin, testLedger })
  } finally {
    await new Promise((resolve, reject) => testServer.close((error) => error ? reject(error) : resolve()))
    testLedger.close()
    rmSync(directory, { recursive: true, force: true })
  }
}

async function makeOrder(origin, key = 'fixture-key-0001') {
  const response = await fetch(`${origin}/api/test/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': key },
    body: JSON.stringify({ productCode: 'ACC-E1-TEST-FIXTURE' }),
  })
  return { response, body: await response.json() }
}

async function webhook(origin, payload, signaturePayload = JSON.stringify(payload), signatureSecret = SECRET) {
  const raw = Buffer.from(signaturePayload)
  const signature = createHmac('sha512', signatureSecret).update(raw).digest('hex')
  const response = await fetch(`${origin}/api/test/webhooks/paystack`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-paystack-signature': signature },
    body: raw,
  })
  return { response, body: await response.json() }
}

test('LOCAL-01 health endpoint labels durable local test mode', async () => {
  await withServer(async ({ origin }) => {
    const response = await fetch(`${origin}/api/test/health`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true, mode: 'local-test-only', persistence: 'durable-private-file', provider: 'disabled' })
  })
})

test('LOCAL-02 creates a synthetic pending test order without checkout', async () => {
  await withServer(async ({ origin }) => {
    const { response, body } = await makeOrder(origin)
    assert.equal(response.status, 201)
    assert.equal(body.order.status, 'pending_payment')
    assert.equal(body.checkout, null)
    assert.match(body.order.reference, /^ACC_TEST_/)
  })
})

test('LOCAL-03 order creation is idempotent for the same client key', async () => {
  await withServer(async ({ origin }) => {
    const first = await makeOrder(origin)
    const second = await makeOrder(origin)
    assert.equal(first.response.status, 201)
    assert.equal(second.response.status, 200)
    assert.equal(first.body.order.id, second.body.order.id)
    const conflicting = await fetch(`${origin}/api/test/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'fixture-key-0001' },
      body: JSON.stringify({ productCode: 'OTHER_SYNTHETIC_SKU' }),
    })
    assert.equal(conflicting.status, 400)
  })
})

test('LOCAL-04 order creation rejects missing idempotency key and client-controlled price', async () => {
  await withServer(async ({ origin }) => {
    const response = await fetch(`${origin}/api/test/orders`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ productCode: 'ACC-E1-TEST-FIXTURE', amount: 1, currency: 'NGN' }),
    })
    assert.equal(response.status, 400)
  })
})

test('LOCAL-05 signature rejects invalid signature before parsing or verifying', async () => {
  await withServer(async ({ origin }) => {
    const { body: order } = await makeOrder(origin)
    const response = await fetch(`${origin}/api/test/webhooks/paystack`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': 'bad' },
      body: JSON.stringify({ event: 'charge.success', data: { reference: order.order.reference } }),
    })
    assert.equal(response.status, 401)
    assert.equal(verificationCalls, 0)
  })
})

test('LOCAL-06 malformed JSON with a valid raw-body signature is rejected', async () => {
  await withServer(async ({ origin }) => {
    const raw = '{broken'
    const signature = createHmac('sha512', SECRET).update(raw).digest('hex')
    const response = await fetch(`${origin}/api/test/webhooks/paystack`, {
      method: 'POST', headers: { 'x-paystack-signature': signature }, body: raw,
    })
    assert.equal(response.status, 400)
  })
})

test('LOCAL-07 unsupported event types do not invoke verifier', async () => {
  await withServer(async ({ origin }) => {
    const { body: order } = await makeOrder(origin)
    const result = await webhook(origin, { event: 'charge.failed', data: { reference: order.order.reference } })
    assert.equal(result.response.status, 400)
    assert.equal(verificationCalls, 0)
  })
})

test('LOCAL-08 signed webhook for unknown reference does not invoke verifier', async () => {
  await withServer(async ({ origin }) => {
    const result = await webhook(origin, { event: 'charge.success', data: { reference: 'ACC_TEST_unknown' } })
    assert.equal(result.response.status, 404)
    assert.equal(verificationCalls, 0)
  })
})

test('LOCAL-09 unavailable authoritative verifier fails closed and preserves pending order', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin)
    verificationResult = new Error('mock verifier offline')
    const result = await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
    assert.equal(result.response.status, 503)
    assert.equal(testLedger.getOrder(created.order.reference).status, 'pending_payment')
    assert.equal(testLedger.hasProcessed(created.order.reference), false)
    assert.equal(testLedger.getQueue(created.order.reference).status, 'retry')
  })
})

test('LOCAL-10 amount, currency, status, and reference mismatches cannot settle', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const mismatches = [
      { id: 'mock_amount', status: 'success', amount: 1, currency: 'NGN' },
      { id: 'mock_currency', status: 'success', amount: 12500, currency: 'USD' },
      { id: 'mock_status', status: 'failed', amount: 12500, currency: 'NGN' },
      { id: 'mock_reference', status: 'success', amount: 12500, currency: 'NGN', reference: 'ACC_TEST_unmatched' },
    ]
    for (const [index, mismatch] of mismatches.entries()) {
      const { body: created } = await makeOrder(origin, `mismatch-fixture-${index}`)
      verificationResult = mismatch
      const result = await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
      assert.equal(result.response.status, 409)
      assert.equal(testLedger.getOrder(created.order.reference).status, 'verification_rejected_test')
      assert.equal(testLedger.getOrder(created.order.reference).verification_status, 'REJECTED')
      assert.equal(testLedger.getEntitlement(created.order.reference), undefined)
    }
  })
})

test('LOCAL-11 valid mocked authoritative verification grants metadata entitlement only', async () => {
  await withServer(async ({ origin }) => {
    const { body: created } = await makeOrder(origin)
    const result = await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
    assert.equal(result.response.status, 200)
    assert.equal(result.body.order.status, 'paid_test_verified')
    assert.equal(result.body.entitlement.status, 'active_test_only')
    assert.equal(result.body.entitlement.contentDelivered, false)
    assert.match(result.body.notice, /no protected content/)
  })
})

test('LOCAL-12 duplicate successful webhook does not duplicate entitlement or reverify', async () => {
  await withServer(async ({ origin }) => {
    const { body: created } = await makeOrder(origin)
    const event = { event: 'charge.success', data: { reference: created.order.reference } }
    const first = await webhook(origin, event)
    const second = await webhook(origin, event)
    assert.equal(first.response.status, 200)
    assert.equal(second.response.status, 200)
    assert.equal(first.body.entitlement.id, second.body.entitlement.id)
    assert.equal(second.body.duplicate, true)
    assert.equal('statusTokenHash' in second.body.order, false)
    assert.equal(verificationCalls, 1)
  })
})

test('LOCAL-13 checkout stays disabled by default and synthetic initialization is auditable when explicitly injected', async () => {
  await withServer(async ({ origin }) => {
    const { body: created } = await makeOrder(origin)
    const response = await fetch(`${origin}/api/test/orders/checkout`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${created.statusToken}` }, body: JSON.stringify({ reference: created.order.reference }),
    })
    assert.equal(response.status, 503)
  })

  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin)
    const response = await fetch(`${origin}/api/test/orders/checkout`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${created.statusToken}` }, body: JSON.stringify({ reference: created.order.reference }),
    })
    assert.equal(response.status, 200)
    assert.equal(testLedger.getOrder(created.order.reference).status, 'payment_initialized')
    const status = await fetch(`${origin}/api/test/orders/${created.order.reference}/status`, { headers: { authorization: `Bearer ${created.statusToken}` } }).then((result) => result.json())
    assert.equal(status.attemptId, created.order.attemptId)
    assert.equal(status.entitlementStatus, 'NONE')
    assert.equal(status.contentDelivered, false)
    const settled = await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
    assert.equal(settled.response.status, 200)
    assert.equal(settled.body.fulfilment.status, 'TEST_RECORD_GENERATED')
    assert.equal(settled.body.fulfilment.contentDelivered, false)
    assert.match(settled.body.fulfilment.id, /^TEST-ACC-C-\d{6}$/)
  }, { checkoutAdapter: { initializeTransaction: async ({ reference }) => ({ authorizationUrl: 'https://checkout.paystack.com/test-only', reference }) } })
})

test('LOCAL-14 fixture amount/currency are server-controlled and IDs follow local synthetic formats', async () => {
  await withServer(async ({ origin }) => {
    const response = await fetch(`${origin}/api/test/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'fixture-key-controlled' },
      body: JSON.stringify({ productCode: 'ACC-E1-TEST-FIXTURE', amount: 1, currency: 'NGN' }),
    })
    const { order } = await response.json()
    assert.equal(response.status, 201)
    assert.equal(order.amount, 12500)
    assert.equal(order.currency, 'NGN')
    assert.match(order.id, /^ACC-PROV-\d{8}-\d{6}$/)
    assert.match(order.attemptId, /^ACC-ATT-\d{8}-\d{6}$/)
  })
})

test('LOCAL-15 durable ledger survives restart, preserves queue/audit, and enforces private modes and exclusive process lock', () => {
  const directory = mkdtempSync(join(tmpdir(), 'acc-restart-'))
  try {
    const first = new TestLedger({ directory })
    const created = first.createOrder({ idempotencyKey: 'durable-key-001', productCode: 'ACC-E1-TEST-FIXTURE', amount: 12500, currency: 'NGN' })
    first.retry(created.order.reference)
    const supportCase = first.createSupportCase({ reference: created.order.reference, category: 'payment_status' })
    first.resolveSupportCase(supportCase.id)
    const verifiedOrder = first.createOrder({ idempotencyKey: 'durable-key-002', productCode: 'ACC-E1-TEST-FIXTURE', amount: 12500, currency: 'NGN' }).order
    first.settle(verifiedOrder.reference, { id: 'mock_txn_persisted', status: 'success', reference: verifiedOrder.reference, amount: verifiedOrder.amount, currency: verifiedOrder.currency })
    assert.throws(() => new TestLedger({ directory }), /already open/)
    assert.throws(() => new TestLedger({ directory: join(process.cwd(), 'public', 'unsafe-test-data') }), /outside the public directory/)
    first.close()
    assert.equal(statSync(directory).mode & 0o777, 0o700)
    assert.equal(statSync(join(directory, 'ledger.json')).mode & 0o777, 0o600)
    const resumed = new TestLedger({ directory })
    assert.equal(resumed.getOrder(created.order.reference).status, 'pending_payment')
    assert.equal(resumed.getQueue(created.order.reference).attempts, 1)
    assert.equal(resumed.getOrder(verifiedOrder.reference).status, 'paid_test_verified')
    assert.equal(resumed.getFulfilment(verifiedOrder.reference).contentDelivered, false)
    assert.equal(resumed.getSupportCase(supportCase.id).status, 'RESOLVED_TEST_ONLY')
    assert.ok(resumed.getAudit().some((entry) => entry.action === 'test.fulfilment_record.generated'))
    assert.equal(resumed.createOrder({ idempotencyKey: 'durable-key-001', productCode: 'ACC-E1-TEST-FIXTURE', amount: 12500, currency: 'NGN' }).order.id, created.order.id)
    resumed.close()
  } finally { rmSync(directory, { recursive: true, force: true }) }
})

test('LOCAL-16 concurrent duplicate settlement is idempotent; synthetic refund revokes entitlement and audits', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'acc-concurrent-'))
  const ledger = new TestLedger({ directory })
  try {
    const order = ledger.createOrder({ idempotencyKey: 'concurrent-key-01', productCode: 'ACC-E1-TEST-FIXTURE', amount: 12500, currency: 'NGN' }).order
    const transaction = { id: 'mock_txn_02', status: 'success', reference: order.reference, amount: order.amount, currency: order.currency }
    const settled = await Promise.all(Array.from({ length: 12 }, () => Promise.resolve().then(() => ledger.settle(order.reference, transaction))))
    assert.equal(settled.filter((result) => !result.duplicate).length, 1)
    assert.equal(ledger.reconcile().paid, 1)
    assert.equal(ledger.reconcile().fulfilmentRecords, 1)
    assert.equal(ledger.getFulfilment(order.reference).contentDelivered, false)
    const revoked = ledger.revoke(order.reference)
    assert.equal(revoked.order.status, 'refunded_test_only')
    assert.equal(revoked.entitlement.status, 'revoked_test_only')
    assert.equal(ledger.revoke(order.reference).duplicate, true)
    assert.equal(ledger.reconcile().revoked, 1)
    assert.ok(ledger.getAudit().some((entry) => entry.action === 'entitlement.revoked_test_only'))
  } finally { ledger.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('LOCAL-17 parallel duplicate webhook deliveries converge on one durable entitlement', async () => {
  await withServer(async ({ origin }) => {
    const { body: created } = await makeOrder(origin, 'parallel-key-0001')
    const event = { event: 'charge.success', data: { reference: created.order.reference } }
    const results = await Promise.all([webhook(origin, event), webhook(origin, event)])
    assert.deepEqual(results.map(({ response }) => response.status), [200, 200])
    assert.equal(results[0].body.entitlement.id, results[1].body.entitlement.id)
    const reconciliation = await fetch(`${origin}/api/test/reconciliation`, { headers: { authorization: `Bearer ${OPERATOR}` } }).then((response) => response.json())
    assert.equal(reconciliation.reconciliation.paid, 1)
    assert.deepEqual(reconciliation.reconciliation.inconsistencies, [])
  })
})

test('LOCAL-18 durable retry recovers verification failure once without duplicate fulfilment', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'retry-recovery-key-01')
    verificationResult = new Error('fixture network unavailable')
    const event = { event: 'charge.success', data: { reference: created.order.reference } }
    assert.equal((await webhook(origin, event)).response.status, 503)
    verificationResult = { id: 'mock_txn_recovered', status: 'success', amount: 12500, currency: 'NGN' }
    const retryPath = `${origin}/api/test/orders/${created.order.reference}/retry`
    const retried = await fetch(retryPath, { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } }).then((response) => response.json())
    assert.equal(retried.order.status, 'paid_test_verified')
    assert.equal('statusTokenHash' in retried.order, false)
    assert.equal(retried.fulfilment.status, 'TEST_RECORD_GENERATED')
    assert.equal(testLedger.getQueue(created.order.reference).attempts, 2)
    const repeated = await fetch(retryPath, { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } }).then((response) => response.json())
    assert.equal(repeated.duplicate, true)
    assert.equal(repeated.fulfilment.id, retried.fulfilment.id)
    assert.equal(verificationCalls, 2)
  })
})

test('LOCAL-19 Paystack adapter fails closed without opt-in and limits configured calls to test keys', async () => {
  assert.throws(() => new PaystackTestAdapter({ secretKey: 'sk_test_fixture', sandboxOptIn: false }), /requires/)
  assert.throws(() => new PaystackTestAdapter({ secretKey: '', sandboxOptIn: true }), /requires/)
  assert.throws(() => new PaystackTestAdapter({ secretKey: 'sk_live_notallowed', sandboxOptIn: true }), /requires/)
  let requestUrl
  const adapter = new PaystackTestAdapter({ secretKey: 'sk_test_fixture123', sandboxOptIn: true, fetchImpl: async (url) => {
    requestUrl = url
    return { ok: true, json: async () => ({ status: true, data: { id: 10, reference: 'ACC_TEST_ref', amount: 12500, currency: 'NGN', status: 'success' } }) }
  } })
  const result = await adapter.verifyTransaction('ACC_TEST_ref')
  assert.equal(result.status, 'success')
  assert.equal(requestUrl, 'https://api.paystack.co/transaction/verify/ACC_TEST_ref')
  const initializer = new PaystackTestAdapter({ secretKey: 'sk_test_fixture123', sandboxOptIn: true, fetchImpl: async () => ({
    ok: true,
    json: async () => ({ status: true, data: { authorization_url: 'https://checkout.paystack.com/test', reference: 'ACC_TEST_ref' } }),
  }) })
  const initialized = await initializer.initializeTransaction({ email: 'synthetic@example.invalid', reference: 'ACC_TEST_ref', amount: 12500, currency: 'NGN' })
  assert.equal(initialized.reference, 'ACC_TEST_ref')
  const unsafeInitializer = new PaystackTestAdapter({ secretKey: 'sk_test_fixture123', sandboxOptIn: true, fetchImpl: async () => ({
    ok: true,
    json: async () => ({ status: true, data: { authorization_url: 'https://phish.invalid/test', reference: 'ACC_TEST_ref' } }),
  }) })
  await assert.rejects(() => unsafeInitializer.initializeTransaction({ email: 'synthetic@example.invalid', reference: 'ACC_TEST_ref', amount: 12500, currency: 'NGN' }), /host is not allowed/)
})

test('LOCAL-20 synthetic support case persists safely with no contact or free-text fields', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'support-fixture-key-01')
    const unsupported = await fetch(`${origin}/api/test/support`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reference: created.order.reference, category: 'access_status', email: 'buyer@example.com' }),
    })
    assert.equal(unsupported.status, 400)
    const response = await fetch(`${origin}/api/test/support`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reference: created.order.reference, category: 'payment_status' }),
    })
    const { supportCase } = await response.json()
    assert.equal(response.status, 201)
    assert.match(supportCase.id, /^ACC-SUP-\d{8}-\d{6}$/)
    assert.equal(supportCase.status, 'OPEN_TEST_ONLY')
    assert.equal(JSON.stringify(testLedger.getAudit()).includes('buyer@example.com'), false)
    const resolved = await fetch(`${origin}/api/test/support/${supportCase.id}`, { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } }).then((result) => result.json())
    assert.equal(resolved.supportCase.status, 'RESOLVED_TEST_ONLY')
    assert.equal(testLedger.getSupportCase(supportCase.id).status, 'RESOLVED_TEST_ONLY')
    const audit = await fetch(`${origin}/api/test/audit`, { headers: { authorization: `Bearer ${OPERATOR}` } }).then((result) => result.json())
    assert.equal(audit.evidence, 'local-synthetic-only')
    assert.ok(audit.audit.some((entry) => entry.action === 'support_case.resolved_test_only'))
  })
})

test('LOCAL-21 ACC aliases issue one-time status credentials and deny public status access', async () => {
  await withServer(async ({ origin }) => {
    const response = await fetch(`${origin}/api/acc/orders`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': 'alias-key-0001' }, body: JSON.stringify({ productCode: 'ACC-E1', amount: 7500 }) })
    const result = await response.json()
    assert.equal(response.status, 201)
    assert.equal(result.order.amount, 12500)
    assert.equal(result.order.currency, 'NGN')
    assert.equal(result.order.productCode, 'ACC-E1-TEST-FIXTURE')
    assert.equal('statusTokenHash' in result.order, false)
    assert.equal(typeof result.statusToken, 'string')
    assert.match(result.order.provisionalOrderId, /^ACC-PROV-\d{8}-\d{6}$/)
    assert.equal(result.order.id, result.order.provisionalOrderId)
    const route = `${origin}/api/acc/orders/${result.order.reference}/status`
    assert.equal((await fetch(route)).status, 401)
    assert.equal((await fetch(route, { headers: { authorization: 'Bearer wrong' } })).status, 401)
    assert.equal((await fetch(route, { headers: { authorization: result.statusToken } })).status, 401)
    assert.equal((await fetch(route, { headers: { authorization: `Bearer ${result.statusToken}` } })).status, 200)
    const idRoute = `${origin}/api/acc/orders/${result.order.provisionalOrderId}/status`
    const idStatus = await fetch(idRoute, { headers: { authorization: `Bearer ${result.statusToken}` } }).then((response) => response.json())
    assert.equal(idStatus.provisionalOrderId, result.order.provisionalOrderId)
    assert.equal(idStatus.finalizedOrderId, null)
    assert.equal(idStatus.paymentStatus, 'pending_payment')
    const initUrl = `${origin}/api/acc/payments/initialize`
    const initBody = { reference: result.order.reference }
    assert.equal((await fetch(initUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(initBody) })).status, 401)
    assert.equal((await fetch(initUrl, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${result.statusToken}` }, body: JSON.stringify(initBody) })).status, 503)
    assert.equal((await fetch(`${origin}/api/acc/payments/verify/${result.order.reference}`)).status, 401)
    const verifyRoute = await fetch(`${origin}/api/acc/payments/verify/${result.order.reference}`, { headers: { authorization: `Bearer ${result.statusToken}` } })
    assert.equal(verifyRoute.status, 200)
    const verification = await verifyRoute.json()
    assert.equal(verification.provider, 'local-test-only')
    assert.equal(verification.verification_status, 'VERIFIED')
    assert.equal(verification.gateway_status, 'SUCCESS')
    assert.equal(verification.verified_amount, 12500)
    assert.equal(verification.verified_currency, 'NGN')
    assert.equal(verification.protection_version, 'ACC-E1-PROT-v1.0')
    assert.equal(verification.licence_class, 'L1-TEST')
    assert.equal(verification.fulfilment_status, 'GENERATED')
    assert.equal(verification.fulfillmentContentDelivered, false)
    const repeatedVerification = await fetch(`${origin}/api/acc/payments/verify/${result.order.reference}`, { headers: { authorization: `Bearer ${result.statusToken}` } })
    assert.equal((await repeatedVerification.json()).duplicate, true)
    assert.equal(verificationCalls, 1)
    const settled = await webhook(origin, { event: 'charge.success', data: { reference: result.order.reference } })
    assert.equal(settled.response.status, 200)
    assert.match(settled.body.order.finalizedOrderId, /^ACC-ORD-\d{8}-\d{6}$/)
    assert.notEqual(settled.body.order.finalizedOrderId, settled.body.order.provisionalOrderId)
    const repeated = await fetch(`${origin}/api/acc/orders`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': 'alias-key-0001' }, body: JSON.stringify({ productCode: 'ACC-E1-TEST-FIXTURE' }) }).then((r) => r.json())
    assert.equal('statusToken' in repeated, false)
  })
})

test('LOCAL-21a direct authoritative verification converges under concurrent owner requests', async () => {
  await withServer(async ({ origin }) => {
    const { body: created } = await makeOrder(origin, 'verify-concurrent-key')
    const url = `${origin}/api/acc/payments/verify/${created.order.reference}`
    const headers = { authorization: `Bearer ${created.statusToken}` }
    const responses = await Promise.all([fetch(url, { headers }), fetch(url, { headers })])
    assert.deepEqual(responses.map(({ status }) => status), [200, 200])
    const bodies = await Promise.all(responses.map((response) => response.json()))
    assert.equal(bodies.filter((body) => body.duplicate).length, 1)
    assert.equal(verificationCalls, 1)
    assert.equal(bodies[0].orderId, bodies[1].orderId)
  })
})

test('LOCAL-21b a gateway transaction ID cannot be reused to grant a second entitlement', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const first = await makeOrder(origin, 'verify-txn-reuse-1')
    const second = await makeOrder(origin, 'verify-txn-reuse-2')
    const verify = (created) => fetch(`${origin}/api/acc/payments/verify/${created.order.reference}`, { headers: { authorization: `Bearer ${created.statusToken}` } })
    assert.equal((await verify(first.body)).status, 200)
    const duplicate = await verify(second.body)
    assert.equal(duplicate.status, 409)
    assert.equal(testLedger.getOrder(second.body.order.reference).verification_status, 'REJECTED')
    assert.equal(testLedger.getEntitlement(second.body.order.reference), undefined)
    assert.equal(testLedger.reconcile().paid, 1)
  })
})

test('LOCAL-21c in-progress verification stays unverified and later success settles once', async () => {
  for (const status of ['pending', 'ongoing', 'processing', 'queued']) {
    await withServer(async ({ origin, testLedger }) => {
      const { body: created } = await makeOrder(origin)
      const reference = created.order.reference
      const url = `${origin}/api/acc/payments/verify/${reference}`
      const headers = { authorization: `Bearer ${created.statusToken}` }
      verificationResult.status = status
      const pending = await fetch(url, { headers })
      assert.equal(pending.status, 202)
      const body = await pending.json()
      assert.equal(body.verification_status, 'UNVERIFIED')
      assert.equal(body.gateway_status, 'PENDING')
      assert.equal(body.gateway_status_raw, status)
      assert.equal(body.processed_at, null)
      assert.equal(body.verified_amount, null)
      assert.equal(body.fulfilment_status, 'NONE')
      assert.equal(testLedger.getEntitlement(reference), undefined)
      assert.equal(testLedger.getQueue(reference).status, 'retry')
      verificationResult.status = 'success'
      assert.equal((await fetch(url, { headers })).status, 200)
      const entitlementId = testLedger.getEntitlement(reference).id
      const duplicate = await fetch(url, { headers }).then((result) => result.json())
      assert.equal(duplicate.duplicate, true)
      assert.equal(testLedger.getEntitlement(reference).id, entitlementId)
      assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
      assert.equal(verificationCalls, 2)
    })
  }
})

test('LOCAL-21d pending verification can later fail without granting access', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin)
    const reference = created.order.reference
    const url = `${origin}/api/acc/payments/verify/${reference}`
    const headers = { authorization: `Bearer ${created.statusToken}` }
    verificationResult.status = 'pending'
    assert.equal((await fetch(url, { headers })).status, 202)
    verificationResult.status = 'failed'
    assert.equal((await fetch(url, { headers })).status, 409)
    assert.equal(testLedger.getOrder(reference).verification_status, 'REJECTED')
    assert.equal(testLedger.getQueue(reference).status, 'failed')
    assert.equal(testLedger.getEntitlement(reference), undefined)
    verificationResult.status = 'success'
    assert.equal((await fetch(url, { headers })).status, 409)
    assert.equal(verificationCalls, 2)
  })
})

test('LOCAL-21e an in-progress status cannot hide mismatched transaction details', async () => {
  await withServer(async ({ origin, testLedger }) => {
    for (const mismatch of [{ amount: 1 }, { currency: 'USD' }, { reference: 'ACC_TEST_wrong' }, { id: '' }]) {
      const { body: created } = await makeOrder(origin, `pending-mismatch-${JSON.stringify(mismatch)}`)
      verificationResult = { id: 'mock_pending', status: 'pending', amount: 12500, currency: 'NGN', ...mismatch }
      const response = await fetch(`${origin}/api/acc/payments/verify/${created.order.reference}`, { headers: { authorization: `Bearer ${created.statusToken}` } })
      assert.equal(response.status, 409)
      assert.equal(testLedger.getOrder(created.order.reference).verification_status, 'REJECTED')
      assert.equal(testLedger.getEntitlement(created.order.reference), undefined)
    }
  })
})

test('LOCAL-21f pending polling followed by duplicate success webhooks grants one entitlement', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin)
    const reference = created.order.reference
    verificationResult.status = 'pending'
    assert.equal((await fetch(`${origin}/api/acc/payments/verify/${reference}`, { headers: { authorization: `Bearer ${created.statusToken}` } })).status, 202)
    verificationResult.status = 'success'
    const payload = JSON.stringify({ event: 'charge.success', data: { reference } })
    const signature = createHmac('sha512', SECRET).update(payload).digest('hex')
    const notify = () => fetch(`${origin}/api/paystack/webhook`, { method: 'POST', headers: { 'x-paystack-signature': signature }, body: payload })
    const responses = await Promise.all([notify(), notify()])
    assert.deepEqual(responses.map((response) => response.status), [200, 200])
    for (let i = 0; i < 50 && !testLedger.hasProcessed(reference); i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(testLedger.hasProcessed(reference), true)
    assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
    assert.equal(testLedger.getQueue(reference).status, 'complete')
  })
})

test('LOCAL-21g synchronous fixture webhook and operator retry report pending truthfully', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin)
    const reference = created.order.reference
    verificationResult.status = 'pending'
    const event = { event: 'charge.success', data: { reference } }
    assert.equal((await webhook(origin, event)).response.status, 202)
    const retryUrl = `${origin}/api/test/orders/${reference}/retry`
    const options = { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } }
    assert.equal((await fetch(retryUrl, options)).status, 202)
    assert.equal(testLedger.getEntitlement(reference), undefined)
    verificationResult.status = 'success'
    assert.equal((await fetch(retryUrl, options)).status, 200)
    assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
  })
})

test('LOCAL-21h pending webhook verification automatically retries after provider recovery', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin)
    const reference = created.order.reference
    verificationResult.status = 'pending'
    assert.equal((await webhook(origin, { event: 'charge.success', data: { reference } })).response.status, 202)
    verificationResult.status = 'success'
    for (let i = 0; i < 300 && !testLedger.hasProcessed(reference); i++) await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(testLedger.hasProcessed(reference), true)
    assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
  })
})

test('LOCAL-21i pending verification and retry state survive a ledger restart', () => {
  const directory = mkdtempSync(join(tmpdir(), 'acc-pending-restart-'))
  let ledger = new TestLedger({ directory })
  try {
    const { order } = ledger.createOrder({ idempotencyKey: 'pending-restart-key', productCode: 'ACC-E1-TEST-FIXTURE', amount: 12500, currency: 'NGN' })
    ledger.recordVerificationPending(order.reference, 'pending')
    ledger.retry(order.reference, 'payment_in_progress')
    ledger.close()
    ledger = new TestLedger({ directory })
    assert.equal(ledger.getOrder(order.reference).verification_status, 'UNVERIFIED')
    assert.equal(ledger.getOrder(order.reference).gateway_status_raw, 'pending')
    assert.ok(ledger.getRetryableReferences().includes(order.reference))
    assert.equal(ledger.getEntitlement(order.reference), undefined)
    const result = ledger.settle(order.reference, { id: 'restart_pending_txn', status: 'success', reference: order.reference, amount: 12500, currency: 'NGN' })
    assert.equal(result.order.verification_status, 'VERIFIED')
    assert.equal(ledger.reconcile().fulfilmentRecords, 1)
  } finally {
    ledger.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('LOCAL-22 signed ACC webhook alias durably queues and returns before verifier completes', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'async-alias-key-01')
    const payload = JSON.stringify({ event: 'charge.success', data: { reference: created.order.reference } })
    const signature = createHmac('sha512', SECRET).update(payload).digest('hex')
    const response = await fetch(`${origin}/api/paystack/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, body: payload })
    assert.equal(response.status, 200)
    assert.equal((await response.json()).accepted, true)
    for (let i = 0; i < 30 && !testLedger.hasProcessed(created.order.reference); i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(testLedger.hasProcessed(created.order.reference), true)
    assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
  })
})

test('LOCAL-22a signed webhook acknowledges a deliberately blocked verifier before it resolves', async () => {
  let releaseVerification
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'blocked-verifier-key-01')
    const payload = JSON.stringify({ event: 'charge.success', data: { reference: created.order.reference } })
    const signature = createHmac('sha512', SECRET).update(payload).digest('hex')
    const response = await fetch(`${origin}/api/paystack/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, body: payload })
    assert.equal(response.status, 200)
    assert.equal(testLedger.getQueue(created.order.reference).status, 'retry')
    assert.equal(testLedger.hasProcessed(created.order.reference), false)
    releaseVerification({ id: 'blocked_then_ok', status: 'success', amount: 12500, currency: 'NGN', reference: created.order.reference })
    for (let i = 0; i < 50 && !testLedger.hasProcessed(created.order.reference); i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(testLedger.hasProcessed(created.order.reference), true)
    assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
  }, { verifier: { verifyTransaction: () => new Promise((resolve) => { releaseVerification = resolve }) } })
})

test('LOCAL-22b webhook queue retries a verifier outage and settles once after recovery', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'async-recovery-key-01')
    verificationResult = new Error('temporary fixture outage')
    const payload = JSON.stringify({ event: 'charge.success', data: { reference: created.order.reference } })
    const signature = createHmac('sha512', SECRET).update(payload).digest('hex')
    const accepted = await fetch(`${origin}/api/paystack/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, body: payload })
    assert.equal(accepted.status, 200)
    for (let i = 0; i < 30 && verificationCalls === 0; i++) await new Promise((resolve) => setTimeout(resolve, 5))
    verificationResult = { id: 'recovered_txn', status: 'success', amount: 12500, currency: 'NGN' }
    for (let i = 0; i < 300 && !testLedger.hasProcessed(created.order.reference); i++) await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(testLedger.hasProcessed(created.order.reference), true)
    assert.equal(testLedger.reconcile().fulfilmentRecords, 1)
    assert.equal(testLedger.getEntitlement(created.order.reference).status, 'active_test_only')
  })
})

test('LOCAL-23 operator routes deny by default and validate an independently hashed operator token', async () => {
  await withServer(async ({ origin }) => {
    assert.equal((await fetch(`${origin}/api/test/audit`)).status, 403)
    assert.equal((await fetch(`${origin}/api/test/audit`, { headers: { authorization: 'Bearer incorrect' } })).status, 403)
    assert.equal((await fetch(`${origin}/api/test/audit`, { headers: { authorization: OPERATOR } })).status, 403)
    assert.equal((await fetch(`${origin}/api/test/audit`, { headers: { authorization: `Bearer ${OPERATOR}` } })).status, 200)
  })
})

test('LOCAL-24 synthetic access allows two devices, blocks third, and revocation blocks subsequent access', async () => {
  await withServer(async ({ origin }) => {
    const { body: created } = await makeOrder(origin, 'device-limits-key-1')
    await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
    const accessUrl = `${origin}/api/test/orders/${created.order.reference}/access`
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${created.statusToken}` }
    for (const deviceId of ['device_0001', 'device_0002']) {
      const result = await fetch(accessUrl, { method: 'POST', headers, body: JSON.stringify({ deviceId }) })
      assert.equal(result.status, 200)
      assert.match((await result.json()).fixtureText, /No book or protected content/)
    }
    const blocked = await fetch(accessUrl, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'device_0003' }) })
    assert.equal(blocked.status, 403)
    const revoked = await fetch(`${origin}/api/test/orders/${created.order.reference}/refund`, { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } })
    assert.equal(revoked.status, 200)
    assert.equal((await fetch(accessUrl, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'device_0001' }) })).status, 403)
  })
})

test('LOCAL-25 exports are workbook-compatible, safely escaped, and source validation fails closed', async () => {
  await withServer(async ({ origin }) => {
    await makeOrder(origin, 'csv-key-000001')
    const auth = { authorization: `Bearer ${OPERATOR}` }
    const csv = await fetch(`${origin}/api/test/exports?kind=Transactions`, { headers: auth }).then((r) => r.text())
    assert.match(csv, /^"provisionalOrderId","finalizedOrderId","reference","createdAt"/)
    assert.match(csv, /ACC_TEST_/)
    for (const kind of ['Fulfilment', 'Campaign', 'Exceptions', 'Dashboard']) assert.equal((await fetch(`${origin}/api/test/exports?kind=${kind}`, { headers: auth })).status, 200)
    assert.equal((await fetch(`${origin}/api/test/source/validate`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ checksum: 'a'.repeat(64) }) })).status, 409)
    assert.equal((await fetch(`${origin}/api/test/source/validate`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ approvedMaster: true, rightsApproved: true, checksum: 'a'.repeat(64) }) })).status, 200)
  }, { approvedSourceChecksum: 'a'.repeat(64), sourceRightsApproved: true })
})

test('LOCAL-26 analytics only stores consented allowlisted fields', async () => {
  await withServer(async ({ origin, testLedger }) => {
    assert.equal((await fetch(`${origin}/api/test/consent-events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'page.view', consent: true }) })).status, 202)
    assert.equal((await fetch(`${origin}/api/test/consent-events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'checkout.started', consent: false }) })).status, 400)
    assert.equal((await fetch(`${origin}/api/test/consent-events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'purchase', email: 'x@example.com' }) })).status, 400)
    assert.equal(JSON.stringify(testLedger.getAudit()).includes('example.com'), false)
  })
})

test('LOCAL-27 backup and restore operate on private synthetic ledger copies only', () => {
  const directory = mkdtempSync(join(tmpdir(), 'acc-backup-'))
  const backupDir = mkdtempSync(join(tmpdir(), 'acc-backup-copy-'))
  const backup = join(backupDir, 'ledger-backup.json')
  try {
    const ledger = new TestLedger({ directory })
    const order = ledger.createOrder({ idempotencyKey: 'backup-key-0001', productCode: 'ACC-E1-TEST-FIXTURE', amount: 12500, currency: 'NGN' }).order
    ledger.createBackup(backup)
    ledger.revoke(order.reference)
    ledger.rollbackFromBackup(backup)
    assert.equal(ledger.getOrder(order.reference).status, 'pending_payment')
    assert.equal(statSync(backup).mode & 0o777, 0o600)
    ledger.close()
  } finally { rmSync(directory, { recursive: true, force: true }); rmSync(backupDir, { recursive: true, force: true }) }
})

test('LOCAL-28 audited support restore regenerates entitlement lineage and supports explicit offline revalidation', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'support-restore-key-1')
    await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
    const firstEntitlement = testLedger.getEntitlement(created.order.reference)
    const supportResponse = await fetch(`${origin}/api/test/support`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reference: created.order.reference, category: 'test_recovery' }) })
    const { supportCase } = await supportResponse.json()
    const restore = await fetch(`${origin}/api/test/support/${supportCase.id}/restore`, { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } }).then((r) => r.json())
    assert.notEqual(restore.entitlement.id, firstEntitlement.id)
    assert.equal(restore.entitlement.previousEntitlementId, firstEntitlement.id)
    assert.match(restore.fixture, /offline-revalidation/)
    const accessHeaders = { 'content-type': 'application/json', authorization: `Bearer ${created.statusToken}` }
    const access = await fetch(`${origin}/api/test/orders/${created.order.reference}/access`, { method: 'POST', headers: accessHeaders, body: JSON.stringify({ deviceId: 'restore_device_1', offline: true }) })
    assert.equal(access.status, 200)
    assert.ok(testLedger.getAudit().some((event) => event.action === 'entitlement.support_restored_test_only'))
  })
})

test('LOCAL-29 expired synthetic entitlement is denied and expiry is recorded', async () => {
  await withServer(async ({ origin, testLedger }) => {
    const { body: created } = await makeOrder(origin, 'expired-fixture-key-1')
    await webhook(origin, { event: 'charge.success', data: { reference: created.order.reference } })
    const access = `${origin}/api/test/orders/${created.order.reference}/access`
    const headers = { authorization: `Bearer ${created.statusToken}`, 'content-type': 'application/json' }
    const first = await fetch(access, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'expiry_device_01' }) })
    assert.equal(first.status, 200)
    const expired = await fetch(`${origin}/api/test/orders/${created.order.reference}/expire`, { method: 'POST', headers: { authorization: `Bearer ${OPERATOR}` } })
    assert.equal(expired.status, 200)
    assert.equal((await fetch(access, { method: 'POST', headers, body: JSON.stringify({ deviceId: 'expiry_device_01' }) })).status, 403)
    assert.ok(testLedger.getAudit().some((entry) => entry.action === 'entitlement.expired_test_fixture'))
  })
})
