import { createServer } from 'node:http'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { TestLedger } from './store.mjs'
import { PaystackTestAdapter, UnconfiguredPaystackVerifier, validatePaystackSignature } from './paystack.mjs'
import { exportCsv } from './exports.mjs'

const MAX_BODY_BYTES = 64 * 1024
const IN_PROGRESS_PAYMENT_STATUSES = new Set(['pending', 'ongoing', 'processing', 'queued'])
const TEST_FIXTURE_PRODUCT = Object.freeze({
  productCode: 'ACC-E1-TEST-FIXTURE',
  amount: Number(process.env.ACC_TEST_E1_AMOUNT ?? 12500),
  currency: 'NGN',
})

if (!Number.isSafeInteger(TEST_FIXTURE_PRODUCT.amount) || TEST_FIXTURE_PRODUCT.amount < 1) {
  throw new Error('ACC_TEST_E1_AMOUNT must be a positive integer in NGN minor units')
}

function send(response, status, payload) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(payload))
}

async function readRawBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Request body too large'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function parseJson(raw) {
  try {
    return JSON.parse(raw.toString('utf8'))
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 })
  }
}

function tokenMatches(token, expectedHash) {
  if (!token || !expectedHash || !/^[a-f0-9]{64}$/i.test(expectedHash)) return false
  const supplied = createHash('sha256').update(token).digest()
  const expected = Buffer.from(expectedHash, 'hex')
  return timingSafeEqual(supplied, expected)
}

function bearerToken(header) {
  return typeof header === 'string' ? header.match(/^Bearer\s+(\S+)$/i)?.[1] : undefined
}

function operatorAllowed(request, operatorHash) {
  return tokenMatches(bearerToken(request.headers.authorization), operatorHash)
}
const publicOrder = (order) => {
  if (!order) return order
  const { statusTokenHash: _secretHash, ...safe } = order
  return safe
}

function verificationResponse(ledger, reference, duplicate = false) {
  const order = ledger.getOrder(reference)
  const entitlement = ledger.getEntitlement(reference)
  const fulfilment = ledger.getFulfilment(reference)
  return {
    reference,
    orderId: order.id,
    provisionalOrderId: order.provisionalOrderId,
    finalizedOrderId: order.finalizedOrderId ?? null,
    attemptId: order.attemptId,
    paymentStatus: order.status,
    verification_status: order.verification_status,
    gateway_status: order.gateway_status,
    gateway_status_raw: order.gateway_status_raw,
    verified_amount: order.verified_amount,
    verified_currency: order.verified_currency,
    webhook_signature_status: order.webhook_signature_status,
    processed_at: order.processed_at,
    protection_version: order.protection_version,
    licence_class: order.licence_class,
    audit_correlation_id: order.audit_correlation_id,
    fulfilment_status: order.fulfilment_status,
    regeneration_count: order.regeneration_count,
    timestamps: {
      created_at: order.created_at,
      initialized_at: order.initialized_at,
      verified_at: order.verified_at,
      refunded_at: order.refunded_at,
      regenerated_at: order.regenerated_at,
      last_regenerated_at: order.last_regenerated_at ?? null,
      expired_at: order.expired_at ?? null,
      verification_rejected_at: order.verification_rejected_at ?? null,
      last_verification_attempt_at: order.last_verification_attempt_at ?? null,
      webhook_signature_validated_at: order.webhook_signature_validated_at ?? null,
    },
    entitlementStatus: entitlement?.status ?? 'NONE',
    fulfillmentStatus: fulfilment?.status ?? 'NONE',
    fulfillmentContentDelivered: false,
    provider: 'local-test-only',
    duplicate,
    notice: 'Authoritative server-side test verification only; this response does not serve protected content.',
  }
}

export function createAccTestServer({
  ledger = new TestLedger(),
  verifier = process.env.PAYSTACK_TEST_SANDBOX === 'true' ? new PaystackTestAdapter() : new UnconfiguredPaystackVerifier(),
  checkoutAdapter = process.env.PAYSTACK_TEST_SANDBOX === 'true' ? new PaystackTestAdapter() : null,
  webhookSecret = process.env.PAYSTACK_TEST_SECRET_KEY,
  operatorTokenHash = process.env.ACC_TEST_OPERATOR_TOKEN_HASH,
  approvedSourceChecksum = process.env.ACC_TEST_APPROVED_SOURCE_SHA256,
  sourceRightsApproved = process.env.ACC_TEST_SOURCE_RIGHTS_APPROVED === 'true',
} = {}) {
  const processing = new Map()
  const retryTimers = new Set()
  let processQueue
  const scheduleRetry = (reference) => {
    const queue = ledger.getQueue(reference)
    if (queue?.status !== 'retry' || !queue.nextAttemptAt) return
    const timer = setTimeout(() => {
      retryTimers.delete(timer)
      processQueue(reference)
    }, Math.max(250, Date.parse(queue.nextAttemptAt) - Date.now()))
    retryTimers.add(timer)
    timer.unref?.()
  }
  const verifyAndSettle = (reference) => {
    if (ledger.hasProcessed(reference)) {
      return Promise.resolve({ state: 'verified', duplicate: true, order: ledger.getOrder(reference), entitlement: ledger.getEntitlement(reference), fulfilment: ledger.getFulfilment(reference) })
    }
    const inFlight = processing.get(reference)
    if (inFlight) return inFlight.then((result) => result.state === 'verified' ? { ...result, duplicate: true } : result)
    const order = ledger.getOrder(reference)
    if (!order) return Promise.resolve({ state: 'unknown' })
    if (order.verification_status === 'REJECTED') return Promise.resolve({ state: 'rejected', order })
    if (order.verification_status !== 'UNVERIFIED' || !['pending_payment', 'payment_initialized'].includes(order.status)) return Promise.resolve({ state: 'ineligible', order })

    const work = (async () => {
      let verified
      try {
        verified = await verifier.verifyTransaction(reference)
      } catch {
        ledger.recordVerificationUnavailable(reference)
        const queue = ledger.retry(reference, 'verification_unavailable')
        scheduleRetry(reference)
        return { state: 'unavailable', order: ledger.getOrder(reference), queue }
      }
      const detailsMatch = verified && verified.reference === order.reference && verified.amount === order.amount && String(verified.currency).toUpperCase() === order.currency && typeof verified.id === 'string' && verified.id.length > 0
      // A matching in-progress transaction may later succeed; it cannot grant access yet.
      if (detailsMatch && IN_PROGRESS_PAYMENT_STATUSES.has(verified.status)) {
        const pending = ledger.recordVerificationPending(reference, verified.status)
        const queue = ledger.retry(reference, 'payment_in_progress')
        scheduleRetry(reference)
        return { state: 'pending', order: pending, queue }
      }
      if (!detailsMatch || verified.status !== 'success') {
        const rejected = ledger.rejectVerification(reference, verified, 'authoritative_transaction_mismatch_or_failure')
        return rejected ? { state: 'rejected', order: rejected } : { state: 'ineligible', order: ledger.getOrder(reference) }
      }
      const settled = ledger.settle(reference, verified)
      if (!settled) {
        if (ledger.hasTransaction(verified.id)) {
          const rejected = ledger.rejectVerification(reference, verified, 'gateway_transaction_id_already_processed')
          return rejected ? { state: 'rejected', order: rejected } : { state: 'ineligible', order: ledger.getOrder(reference) }
        }
        if (ledger.hasProcessed(reference)) return { state: 'verified', duplicate: true, order: ledger.getOrder(reference), entitlement: ledger.getEntitlement(reference), fulfilment: ledger.getFulfilment(reference) }
        return { state: 'ineligible', order: ledger.getOrder(reference) }
      }
      return { state: 'verified', ...settled }
    })()
    processing.set(reference, work)
    return work.finally(() => processing.delete(reference))
  }
  processQueue = (reference) => {
    queueMicrotask(async () => {
      try {
        await verifyAndSettle(reference)
      } catch {
        ledger.retry(reference, 'internal_verification_error')
        scheduleRetry(reference)
      }
    })
  }
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (request.method === 'GET' && url.pathname === '/api/test/health') {
      return send(response, 200, { ok: true, mode: 'local-test-only', persistence: 'durable-private-file', provider: checkoutAdapter ? 'paystack-test-opt-in' : 'disabled' })
    }

    try {
      const operatorRoute = /\/(?:retry|refund|expire)$/.test(url.pathname) || url.pathname === '/api/test/audit' || url.pathname === '/api/test/reconciliation' || url.pathname.startsWith('/api/test/support/') || url.pathname === '/api/test/exports' || url.pathname.startsWith('/api/test/backup') || url.pathname === '/api/test/source/validate'
      if (operatorRoute && !operatorAllowed(request, operatorTokenHash)) return send(response, 403, { error: 'Operator authorization is not configured or valid' })
      if (request.method === 'POST' && ['/api/test/orders', '/api/acc/orders'].includes(url.pathname)) {
        const body = parseJson(await readRawBody(request))
        const requestedProductCode = body?.productCode
        const idempotencyKey = request.headers['idempotency-key']
        if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
          return send(response, 400, { error: 'A valid Idempotency-Key header is required' })
        }
        if (!['ACC-E1', TEST_FIXTURE_PRODUCT.productCode].includes(requestedProductCode)) {
          return send(response, 400, { error: 'Only the configured synthetic fixture product is available' })
        }
        const statusToken = randomBytes(32).toString('base64url')
        const statusTokenHash = createHash('sha256').update(statusToken).digest('hex')
        const result = ledger.createOrder({ idempotencyKey, ...TEST_FIXTURE_PRODUCT, statusTokenHash })
        if (result.conflict) return send(response, 409, { error: 'Idempotency-Key was already used for a different order request' })
        return send(response, result.created ? 201 : 200, {
          order: publicOrder(result.order),
          ...(result.created ? { statusToken } : {}),
          checkout: null,
          notice: 'Synthetic test record only; no payment was initiated. Status token is shown once.',
        })
      }

      if (request.method === 'POST' && ['/api/test/orders/checkout', '/api/acc/payments/initialize'].includes(url.pathname)) {
        const body = parseJson(await readRawBody(request))
        const order = ledger.getOrder(body?.reference)
        if (!ledger.authenticateOrder(order?.reference, bearerToken(request.headers.authorization))) return send(response, 401, { error: 'Valid synthetic order bearer token required' })
        if (!order || order.status !== 'pending_payment') return send(response, 404, { error: 'Unknown pending synthetic order' })
        if (!checkoutAdapter) return send(response, 503, { error: 'Paystack test checkout is not explicitly enabled' })
        try {
          const checkout = await checkoutAdapter.initializeTransaction({ email: 'synthetic-test@example.invalid', reference: order.reference, amount: order.amount, currency: order.currency })
          if (!ledger.markPaymentInitialized(order.reference, checkout.reference)) return send(response, 409, { error: 'Synthetic order changed before initialization was recorded' })
          return send(response, 200, { checkout, notice: 'Test transaction only; synthetic fixture identity; no content delivery.' })
        } catch { return send(response, 503, { error: 'Paystack test checkout unavailable' }) }
      }

      if (request.method === 'POST' && ['/api/test/webhooks/paystack', '/api/paystack/webhook'].includes(url.pathname)) {
        const compatibilityWebhook = url.pathname === '/api/paystack/webhook'
        const raw = await readRawBody(request)
        if (!validatePaystackSignature(raw, request.headers['x-paystack-signature'], webhookSecret)) {
          return send(response, 401, { error: 'Invalid Paystack signature' })
        }
        const body = parseJson(raw)
        const reference = body?.data?.reference
        if (body?.event !== 'charge.success' || typeof reference !== 'string') {
          return send(response, 400, { error: 'Unsupported or malformed webhook event' })
        }
        const order = ledger.getOrder(reference)
        if (!order) return send(response, 404, { error: 'Unknown test order reference' })
        if (!compatibilityWebhook) {
          ledger.recordWebhookSignature(reference)
          const result = await verifyAndSettle(reference)
          if (result.state === 'pending') return send(response, 202, { ...verificationResponse(ledger, reference), notice: 'Payment is still in progress; no entitlement or content was created.' })
          if (result.state === 'unavailable') return send(response, 503, { error: 'Authoritative transaction verification unavailable', order: publicOrder(result.order), queue: result.queue })
          if (result.state === 'rejected') return send(response, 409, { error: 'Authoritative transaction failed or did not match the server-owned fixture', order: publicOrder(result.order) })
          if (result.state !== 'verified') return send(response, 409, { error: 'Order is not eligible for authoritative verification' })
          return send(response, 200, { accepted: true, duplicate: result.duplicate, order: publicOrder(result.order), entitlement: result.entitlement, fulfilment: result.fulfilment, notice: 'Test entitlement metadata only; no protected content was delivered.' })
        }
        const queued = ledger.enqueueWebhook(reference, request.headers['x-paystack-event-id'])
        if (!queued) return send(response, 404, { error: 'Unknown synthetic test order reference' })
        if (queued.conflict) return send(response, 409, { error: 'Paystack event ID was already recorded for a different synthetic reference' })
        processQueue(reference)
        return send(response, 200, { accepted: true, duplicate: queued.duplicate, queueStatus: queued.queue?.status ?? 'waiting', notice: 'Durably queued synthetic verification; processing is asynchronous. No content delivery.' })
      }
      const statusMatch = url.pathname.match(/^\/(?:api\/test\/orders\/([A-Za-z0-9_-]+)\/status|api\/acc\/orders\/([A-Za-z0-9_-]+)\/status)$/)
      if (request.method === 'GET' && statusMatch) {
        const requestedId = statusMatch[1] ?? statusMatch[2]
        const order = requestedId.startsWith('ACC_TEST_') ? ledger.getOrder(requestedId) : ledger.getOrderById(requestedId)
        if (!ledger.authenticateOrder(order?.reference, bearerToken(request.headers.authorization))) return send(response, 401, { error: 'Valid synthetic order status bearer token required' })
        if (!order) return send(response, 404, { error: 'Unknown synthetic order' })
        const reference = order.reference
        return send(response, 200, {
          orderId: order.id,
          provisionalOrderId: order.provisionalOrderId,
          finalizedOrderId: order.finalizedOrderId ?? null,
          attemptId: order.attemptId,
          status: order.status,
          paymentStatus: order.status,
          createdAt: order.createdAt,
          initializedAt: order.initializedAt ?? null,
          verifiedAt: order.verifiedAt ?? null,
          entitlementStatus: ledger.getEntitlement(order.reference)?.status ?? 'NONE',
          licenceStatus: ledger.getEntitlement(order.reference)?.status ?? 'NONE',
          protectionStatus: ledger.getEntitlement(order.reference)?.status === 'active_test_only' ? 'TEST_FIXTURE_ONLY' : 'NOT_ACTIVE',
          fulfilmentStatus: ledger.getFulfilment(order.reference)?.status ?? 'NONE',
          fulfillmentStatus: ledger.getFulfilment(order.reference)?.status ?? 'NONE',
          queueStatus: ledger.getQueue(order.reference)?.status ?? 'NONE',
          contentDelivered: false,
          verification_status: order.verification_status,
          gateway_status: order.gateway_status,
          gateway_status_raw: order.gateway_status_raw,
          verified_amount: order.verified_amount,
          verified_currency: order.verified_currency,
          webhook_signature_status: order.webhook_signature_status,
          processed_at: order.processed_at,
          protection_version: order.protection_version,
          licence_class: order.licence_class,
          audit_correlation_id: order.audit_correlation_id,
          fulfilment_status: order.fulfilment_status,
          regeneration_count: order.regeneration_count,
          timestamps: { created_at: order.created_at, initialized_at: order.initialized_at, verified_at: order.verified_at, refunded_at: order.refunded_at, regenerated_at: order.regenerated_at, last_regenerated_at: order.last_regenerated_at ?? null, expired_at: order.expired_at ?? null, verification_rejected_at: order.verification_rejected_at ?? null, last_verification_attempt_at: order.last_verification_attempt_at ?? null, webhook_signature_validated_at: order.webhook_signature_validated_at ?? null },
        })
      }
       const verifyMatch = url.pathname.match(/^\/api\/acc\/payments\/verify\/(ACC_TEST_[A-Za-z0-9-]+)$/)
       if (request.method === 'GET' && verifyMatch) {
         const reference = verifyMatch[1]
         const order = ledger.getOrder(reference)
         if (!order) return send(response, 404, { error: 'Unknown synthetic order' })
         const authorized = ledger.authenticateOrder(reference, bearerToken(request.headers.authorization)) || operatorAllowed(request, operatorTokenHash)
         if (!authorized) return send(response, 401, { error: 'Owner or configured operator bearer token required' })
         if (order.verification_status === 'VERIFIED') return send(response, 200, verificationResponse(ledger, reference, true))
         if (order.verification_status === 'REJECTED') return send(response, 409, { ...verificationResponse(ledger, reference), error: 'Authoritative verification rejected this synthetic transaction' })
         const result = await verifyAndSettle(reference)
         if (result.state === 'pending') return send(response, 202, { ...verificationResponse(ledger, reference), notice: 'Payment is still in progress; no entitlement or content was created.' })
         if (result.state === 'unavailable') return send(response, 503, { ...verificationResponse(ledger, reference), error: 'Authoritative verification unavailable; no entitlement was created.' })
         if (result.state === 'rejected') return send(response, 409, { ...verificationResponse(ledger, reference), error: 'Authoritative transaction failed or did not match the configured test fixture.' })
         if (result.state !== 'verified') return send(response, 409, { ...verificationResponse(ledger, reference), error: 'Order is not eligible for verification.' })
         return send(response, 200, verificationResponse(ledger, reference, result.duplicate))
       }
      const accessMatch = url.pathname.match(/^\/api\/test\/orders\/(ACC_TEST_[A-Za-z0-9-]+)\/access$/)
      if (request.method === 'POST' && accessMatch) {
        const body = parseJson(await readRawBody(request))
        const reference = accessMatch[1]
        if (!ledger.authenticateOrder(reference, bearerToken(request.headers.authorization))) return send(response, 401, { error: 'Valid synthetic order bearer token required' })
        if (typeof body?.deviceId !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(body.deviceId)) return send(response, 400, { error: 'Synthetic device ID required' })
        const registration = ledger.registerDevice(reference, body.deviceId)
        if (!registration.allowed) return send(response, 403, registration)
        const access = ledger.accessFixture(reference, body.deviceId, body.offline === true)
        return access.allowed ? send(response, 200, access) : send(response, 403, { allowed: false, error: 'No active synthetic entitlement' })
      }
      if (request.method === 'POST' && url.pathname === '/api/test/consent-events') {
        const body = parseJson(await readRawBody(request))
        return ledger.recordConsentEvent(body) ? send(response, 202, { accepted: true, sink: 'local-only' }) : send(response, 400, { error: 'Event is not in the local analytics allowlist' })
      }
      if (request.method === 'GET' && url.pathname === '/api/test/exports') {
        const kind = url.searchParams.get('kind')
        const csv = exportCsv(ledger, kind)
        if (csv === null) return send(response, 400, { error: 'Unknown synthetic CSV export kind' })
        response.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${kind.toLowerCase()}-synthetic.csv"`, 'cache-control': 'no-store' })
        return response.end(csv)
      }
      if (request.method === 'POST' && url.pathname === '/api/test/source/validate') {
        const body = parseJson(await readRawBody(request))
        const approved = body?.approvedMaster === true && typeof body.checksum === 'string' && /^[a-f0-9]{64}$/i.test(body.checksum) && sourceRightsApproved && /^[a-f0-9]{64}$/i.test(approvedSourceChecksum ?? '') && body.checksum.toLowerCase() === approvedSourceChecksum.toLowerCase()
        return send(response, approved ? 200 : 409, { accepted: approved, source: 'metadata-only', error: approved ? undefined : 'A server-configured approved master checksum and rights evidence are required; no source file is present or served.' })
      }
      const restoreMatch = url.pathname.match(/^\/api\/test\/support\/(ACC-SUP-\d{8}-\d{6})\/restore$/)
      if (request.method === 'POST' && restoreMatch) {
        const supportCase = ledger.getSupportCase(restoreMatch[1])
        const result = supportCase && ledger.restoreSupport(supportCase.reference, supportCase.id)
        return result ? send(response, 200, result) : send(response, 409, { error: 'Support restore is not eligible' })
      }
      const retryMatch = url.pathname.match(/^\/api\/test\/orders\/(ACC_TEST_[A-Za-z0-9-]+)\/retry$/)
       if (request.method === 'POST' && retryMatch) {
         const reference = retryMatch[1]
         if (ledger.hasProcessed(reference)) {
           return send(response, 200, { duplicate: true, entitlement: ledger.getEntitlement(reference), fulfilment: ledger.getFulfilment(reference), notice: 'Existing synthetic fulfilment record; nothing was delivered.' })
         }
         const order = ledger.getOrder(reference)
         if (!order || order.verification_status !== 'UNVERIFIED' || !['pending_payment', 'payment_initialized'].includes(order.status)) return send(response, 409, { error: 'Synthetic order is not retryable' })
         const queue = ledger.retry(reference, 'operator_retry_requested')
         if (!queue || queue.status === 'failed') return send(response, 409, { error: 'Synthetic retry limit reached' })
         const result = await verifyAndSettle(reference)
         if (result.state === 'pending') return send(response, 202, { ...verificationResponse(ledger, reference), queue: result.queue, notice: 'Payment remains in progress; no entitlement or content was created.' })
         if (result.state === 'unavailable') return send(response, 503, { queue: ledger.getQueue(reference), order: publicOrder(result.order), notice: 'Verification remains unavailable; no entitlement or content was created.' })
         if (result.state === 'rejected') return send(response, 409, { queue: ledger.getQueue(reference), order: publicOrder(result.order), error: 'Authoritative transaction details do not match the synthetic order' })
         return result.state === 'verified' ? send(response, 200, { queue: ledger.getQueue(reference), ...result, order: publicOrder(result.order), notice: 'Synthetic retry created metadata only; no content was delivered.' }) : send(response, 409, { error: 'Synthetic order could not be settled' })
       }
      const refundMatch = url.pathname.match(/^\/api\/test\/orders\/(ACC_TEST_[A-Za-z0-9-]+)\/refund$/)
      if (request.method === 'POST' && refundMatch) {
        const result = ledger.revoke(refundMatch[1])
        return result ? send(response, 200, { ...result, notice: 'Synthetic refund/revocation only; no provider refund or content operation occurred.' }) : send(response, 409, { error: 'No active synthetic entitlement to revoke' })
      }
      const expireMatch = url.pathname.match(/^\/api\/test\/orders\/(ACC_TEST_[A-Za-z0-9-]+)\/expire$/)
      if (request.method === 'POST' && expireMatch) {
        const result = ledger.expireEntitlementForTest(expireMatch[1])
        return result ? send(response, 200, { entitlement: result, notice: 'Synthetic expiry fixture only.' }) : send(response, 409, { error: 'No active synthetic entitlement to expire' })
      }
      if (request.method === 'POST' && url.pathname === '/api/test/support') {
        const body = parseJson(await readRawBody(request))
        if (Object.keys(body ?? {}).some((key) => !['reference', 'category'].includes(key))) {
          return send(response, 400, { error: 'Support fixture accepts only a synthetic reference and an approved test category; no personal or free-text data' })
        }
        const supportCase = ledger.createSupportCase({ reference: body?.reference ?? null, category: body?.category })
        return supportCase ? send(response, 201, { supportCase, notice: 'Local synthetic support record only; no message was sent and no contact was collected.' }) : send(response, 400, { error: 'Unknown order or unsupported synthetic support category' })
      }
      const supportMatch = url.pathname.match(/^\/api\/test\/support\/(ACC-SUP-\d{8}-\d{6})$/)
      if (request.method === 'GET' && supportMatch) {
        const supportCase = ledger.getSupportCase(supportMatch[1])
        return supportCase ? send(response, 200, { supportCase }) : send(response, 404, { error: 'Unknown synthetic support case' })
      }
      if (request.method === 'POST' && supportMatch) {
        const result = ledger.resolveSupportCase(supportMatch[1])
        return result ? send(response, 200, { ...result, notice: 'Synthetic support status only; no customer contact occurred.' }) : send(response, 404, { error: 'Unknown synthetic support case' })
      }
      if (request.method === 'GET' && url.pathname === '/api/test/audit') return send(response, 200, { audit: ledger.getAudit(), evidence: 'local-synthetic-only' })
      if (request.method === 'GET' && url.pathname === '/api/test/reconciliation') return send(response, 200, { reconciliation: ledger.reconcile() })
      return send(response, 404, { error: 'Not found' })
    } catch (error) {
      return send(response, error.status ?? 400, { error: error.status === 413 ? error.message : 'Invalid request' })
    }
  })
  server.on('close', () => {
    for (const timer of retryTimers) clearTimeout(timer)
    retryTimers.clear()
  })
  for (const reference of ledger.getRetryableReferences()) processQueue(reference)
  return server
}
