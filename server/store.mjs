import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { chmodSync, closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const EMPTY = () => ({ orders: {}, attempts: {}, idempotency: {}, entitlements: {}, fulfilments: {}, supportCases: {}, queue: {}, audit: [], processedReferences: {}, sequences: {}, devices: {}, events: {}, webhookEvents: {} })
const PROTECTION_VERSION = 'ACC-E1-PROT-v1.0'
const LICENCE_CLASS = 'L1-TEST'
const dateStamp = () => new Date().toISOString().slice(0, 10).replaceAll('-', '')
const hash = (value) => createHash('sha256').update(value).digest('hex')
const equal = (left, right) => { const a = Buffer.from(left ?? ''); const b = Buffer.from(right ?? ''); return a.length === b.length && timingSafeEqual(a, b) }

function nextId(state, sequenceName, prefix, date = false) {
  const key = date ? `${sequenceName}:${dateStamp()}` : sequenceName
  state.sequences[key] = (state.sequences[key] ?? 0) + 1
  const suffix = String(state.sequences[key]).padStart(6, '0')
  return date ? `${prefix}-${dateStamp()}-${suffix}` : `${prefix}-${suffix}`
}

/** Durable synthetic-only ledger. A directory lock deliberately excludes other processes. */
export class TestLedger {
  #directory
  #dataPath
  #lockPath
  #state
  #closed = false

  constructor({ directory = process.env.ACC_TEST_DATA_DIR ?? join(process.env.HOME ?? '/tmp', '.local', 'state', 'acc-test') } = {}) {
    this.#directory = resolve(directory)
    const publicDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
    const publicRelative = relative(publicDirectory, this.#directory)
    if (!isAbsolute(this.#directory) || publicRelative === '' || (!publicRelative.startsWith(`..${sep}`) && publicRelative !== '..')) {
      throw new Error('Test ledger path must be outside the public directory')
    }
    mkdirSync(this.#directory, { recursive: true, mode: 0o700 })
    chmodSync(this.#directory, 0o700)
    this.#dataPath = join(this.#directory, 'ledger.json')
    this.#lockPath = join(this.#directory, 'ledger.lock')
    try {
      const fd = openSync(this.#lockPath, 'wx', 0o600)
      writeFileSync(fd, `${process.pid}\n`)
      fsyncSync(fd)
      closeSync(fd)
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('Test ledger is already open; remove stale lock only after confirming no server is running')
      throw error
    }
    try {
      if (existsSync(this.#dataPath)) {
        chmodSync(this.#dataPath, 0o600)
        this.#state = JSON.parse(readFileSync(this.#dataPath, 'utf8'))
        Object.assign(this.#state, Object.fromEntries(Object.entries(EMPTY()).filter(([key]) => !(key in this.#state))))
        this.#migrate(this.#state)
        this.#validate(this.#state)
      } else {
        this.#state = EMPTY()
        this.#write(this.#state)
      }
    } catch (error) {
      this.close()
      throw new Error(`Refusing unsafe or corrupt test ledger: ${error.message}`)
    }
  }

  #validate(state) {
    const required = ['orders', 'attempts', 'idempotency', 'entitlements', 'fulfilments', 'supportCases', 'queue', 'audit', 'processedReferences', 'sequences']
    if (!state || !required.every((key) => key in state) ||
      Object.values(state.orders).some((order) => !order.reference?.startsWith('ACC_TEST_') || order.productCode !== 'ACC-E1-TEST-FIXTURE' || order.currency !== 'NGN' || !['UNVERIFIED', 'VERIFIED', 'REJECTED'].includes(order.verification_status) || !['NONE', 'GENERATED'].includes(order.fulfilment_status) || !['NOT_RECEIVED', 'VALID'].includes(order.webhook_signature_status) || !Number.isSafeInteger(order.amount) || order.protection_version !== PROTECTION_VERSION || order.licence_class !== LICENCE_CLASS || order.content_delivered !== false || (order.verification_status === 'VERIFIED' && (order.status !== 'paid_test_verified' && order.status !== 'refunded_test_only' || order.verified_amount !== order.amount || order.verified_currency !== 'NGN' || !order.processed_at || order.fulfilment_status !== 'GENERATED')) || (order.verification_status === 'REJECTED' && (order.status !== 'verification_rejected_test' || state.entitlements?.[order.reference])) || (order.verification_status === 'UNVERIFIED' && !['pending_payment', 'payment_initialized'].includes(order.status))) ||
      Object.values(state.fulfilments).some((copy) => copy.contentDelivered !== false || copy.copyKind !== 'metadata_only' || copy.status === 'DELIVERED')) {
      throw new Error('Ledger schema or synthetic-only data validation failed')
    }
  }

  #migrate(state) {
    for (const order of Object.values(state.orders ?? {})) {
      const verified = ['paid_test_verified', 'refunded_test_only'].includes(order.status)
      order.verification_status ??= verified ? 'VERIFIED' : 'UNVERIFIED'
      order.gateway_status ??= verified ? 'SUCCESS' : (order.status === 'payment_initialized' ? 'INITIALIZED' : 'NOT_STARTED')
      order.gateway_status_raw ??= verified ? 'success' : null
      order.verified_amount ??= verified ? order.amount : null
      order.verified_currency ??= verified ? order.currency : null
      order.webhook_signature_status ??= 'NOT_RECEIVED'
      order.processed_at ??= order.verifiedAt ?? null
      order.protection_version ??= PROTECTION_VERSION
      order.licence_class ??= LICENCE_CLASS
      order.audit_correlation_id ??= order.auditCorrelationId
      order.fulfilment_status ??= state.fulfilments?.[order.reference] ? 'GENERATED' : 'NONE'
      order.regeneration_count ??= Math.max(0, (state.entitlements?.[order.reference]?.lineage?.length ?? 1) - 1)
      order.created_at ??= order.createdAt
      order.initialized_at ??= order.initializedAt ?? null
      order.verified_at ??= order.verifiedAt ?? null
      order.refunded_at ??= order.refundedAt ?? null
      order.regenerated_at ??= order.restoredAt ?? null
      order.content_delivered ??= false
    }
  }

  #write(state) {
    const temp = join(this.#directory, `.ledger-${randomUUID()}.tmp`)
    const fd = openSync(temp, 'wx', 0o600)
    try {
      writeFileSync(fd, JSON.stringify(state))
      fsyncSync(fd)
    } finally { closeSync(fd) }
    renameSync(temp, this.#dataPath)
    const dirFd = openSync(this.#directory, 'r')
    try { fsyncSync(dirFd) } finally { closeSync(dirFd) }
  }

  #commit(mutator) {
    if (this.#closed) throw new Error('Test ledger is closed')
    const next = structuredClone(this.#state)
    const result = mutator(next)
    this.#validate(next)
    this.#write(next)
    this.#state = next
    return result
  }

  close() {
    if (this.#closed) return
    this.#closed = true
    try { unlinkSync(this.#lockPath) } catch {}
  }

  createOrder({ idempotencyKey, productCode, amount, currency, statusTokenHash }) {
    return this.#commit((s) => {
      const priorId = s.idempotency[idempotencyKey]
      if (priorId) {
        const priorOrder = s.orders[priorId]
        const sameRequest = priorOrder.productCode === productCode && priorOrder.amount === amount && priorOrder.currency === currency.toUpperCase()
        return { order: priorOrder, created: false, conflict: !sameRequest }
      }
      const at = new Date().toISOString()
      const order = {
        id: nextId(s, 'provisionalOrders', 'ACC-PROV', true),
        provisionalOrderId: null,
        attemptId: nextId(s, 'attempts', 'ACC-ATT', true),
        auditCorrelationId: `TEST-AUD-${randomUUID()}`,
        audit_correlation_id: null,
        reference: `ACC_TEST_${randomUUID()}`,
        productCode,
        sourceAttribution: 'synthetic_local_fixture',
        campaignCode: 'TEST_NOT_A_LIVE_CAMPAIGN',
        amount,
        currency: currency.toUpperCase(),
        status: 'pending_payment',
        verification_status: 'UNVERIFIED',
        gateway_status: 'NOT_STARTED',
        gateway_status_raw: null,
        verified_amount: null,
        verified_currency: null,
        webhook_signature_status: 'NOT_RECEIVED',
        processed_at: null,
        protection_version: PROTECTION_VERSION,
        licence_class: LICENCE_CLASS,
        fulfilment_status: 'NONE',
        regeneration_count: 0,
        content_delivered: false,
        createdAt: at,
        created_at: at,
        initialized_at: null,
        verified_at: null,
        refunded_at: null,
        regenerated_at: null,
        statusTokenHash,
      }
      order.audit_correlation_id = order.auditCorrelationId
      order.provisionalOrderId = order.id
      const attempt = { id: order.attemptId, orderId: order.id, reference: order.reference, status: 'created', createdAt: at }
      s.orders[order.reference] = order
      s.attempts[attempt.id] = attempt
      s.idempotency[idempotencyKey] = order.reference
      s.queue[order.reference] = { reference: order.reference, kind: 'payment_verification_and_synthetic_fulfilment', status: 'waiting', attempts: 0, nextAttemptAt: null }
      s.audit.push({ at, action: 'order.created', orderId: order.id, attemptId: attempt.id, reference: order.reference, correlationId: order.auditCorrelationId })
      return { order, created: true }
    })
  }

  getOrder(reference) { return structuredClone(this.#state.orders[reference]) }
  getOrderById(id) {
    const order = Object.values(this.#state.orders).find((entry) => entry.id === id || entry.provisionalOrderId === id || entry.finalizedOrderId === id)
    return structuredClone(order)
  }
  hasProcessed(reference) { return Boolean(this.#state.processedReferences[reference]) }
  hasTransaction(transactionId) { return Object.values(this.#state.processedReferences).includes(transactionId) }
  getEntitlement(reference) { return structuredClone(this.#state.entitlements[reference]) }
  getFulfilment(reference) { return structuredClone(this.#state.fulfilments[reference]) }
  getSupportCase(id) { return structuredClone(this.#state.supportCases[id]) }
  getQueue(reference) { return structuredClone(this.#state.queue[reference]) }
  getAudit() { return structuredClone(this.#state.audit) }
  getAllOrders() { return structuredClone(Object.values(this.#state.orders)) }
  getRetryableReferences() { return Object.values(this.#state.queue).filter((queue) => ['waiting', 'retry'].includes(queue.status)).map((queue) => queue.reference) }

  authenticateOrder(reference, token) {
    const stored = this.#state.orders[reference]?.statusTokenHash
    return Boolean(stored && typeof token === 'string' && equal(stored, hash(token)))
  }

  recordWebhookSignature(reference) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      if (!order) return false
      const at = new Date().toISOString()
      order.webhook_signature_status = 'VALID'
      order.webhook_signature_validated_at = at
      s.audit.push({ at, action: 'webhook.signature_valid_test_only', reference, correlationId: order.auditCorrelationId })
      return true
    })
  }

  enqueueWebhook(reference, eventId) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      if (!order) return null
      const at = new Date().toISOString()
      if (eventId && s.webhookEvents[eventId]) {
        const prior = s.webhookEvents[eventId]
        return { duplicate: true, conflict: prior.reference !== reference, queue: s.queue[reference] }
      }
      if (eventId) s.webhookEvents[eventId] = { reference, acceptedAt: at }
      order.webhook_signature_status = 'VALID'
      order.webhook_signature_validated_at = at
      const queue = s.queue[reference]
      if (queue.status !== 'complete' && queue.status !== 'cancelled') {
        queue.status = 'retry'
        queue.nextAttemptAt = at
      }
      s.audit.push({ at, action: 'webhook.enqueued_test_only', reference, signatureStatus: 'VALID', correlationId: order.auditCorrelationId })
      return { duplicate: false, queue }
    })
  }

  registerDevice(reference, deviceId) {
    return this.#commit((s) => {
      const entitlement = s.entitlements[reference]
      if (!entitlement || entitlement.status !== 'active_test_only') return { allowed: false, reason: 'inactive_entitlement' }
      const devices = s.devices[reference] ?? (s.devices[reference] = {})
      if (!devices[deviceId] && Object.keys(devices).length >= 2) return { allowed: false, reason: 'device_limit' }
      devices[deviceId] ??= { registeredAt: new Date().toISOString(), status: 'active' }
      return { allowed: true, devices: Object.keys(devices).length }
    })
  }

  accessFixture(reference, deviceId, offline = false) {
    const entitlement = this.#state.entitlements[reference]
    const device = this.#state.devices[reference]?.[deviceId]
    if (!entitlement || entitlement.status !== 'active_test_only' || !entitlement.expiresAt || Date.now() > Date.parse(entitlement.expiresAt) || !device || device.status !== 'active') return { allowed: false }
    if (offline && (!entitlement.offlineRevalidationUntil || Date.now() > Date.parse(entitlement.offlineRevalidationUntil))) return { allowed: false }
    return { allowed: true, fixtureText: 'Synthetic ACC-E1 access fixture. No book or protected content is provided.' }
  }

  restoreSupport(reference, supportCaseId) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      const supportCase = s.supportCases[supportCaseId]
      const entitlement = s.entitlements[reference]
      if (!order || !supportCase || supportCase.reference !== reference || supportCase.category !== 'test_recovery' || supportCase.status !== 'OPEN_TEST_ONLY' || !entitlement || order.status === 'refunded_test_only') return null
      const at = new Date().toISOString()
      entitlement.status = 'regenerated_test_only'
      entitlement.revokedAt = at
      const regeneratedId = nextId(s, 'entitlements', 'TEST-ACC-LIC')
      const regenerated = {
        id: regeneratedId, orderId: order.id, productCode: order.productCode,
        status: 'active_test_only', grantedAt: at, restoredAt: at, contentDelivered: false,
        licenceClass: order.licence_class, protectionVersion: order.protection_version,
        previousEntitlementId: entitlement.id, lineage: [...(entitlement.lineage ?? [entitlement.id]), regeneratedId],
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        offlineRevalidationUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }
      s.entitlements[reference] = regenerated
      order.regeneration_count += 1
      order.regenerated_at = at
      order.last_regenerated_at = at
      order.fulfilment_status = 'GENERATED'
      const fulfilment = {
        id: nextId(s, 'fulfilments', 'TEST-ACC-C'), licenceId: regenerated.id,
        orderId: order.finalizedOrderId, status: 'TEST_RECORD_GENERATED', copyKind: 'metadata_only',
        contentDelivered: false, generatedAt: at, regeneratedAt: at,
        sourceAttribution: 'synthetic_local_fixture', regenerationCount: order.regeneration_count,
      }
      s.fulfilments[reference] = fulfilment
      s.audit.push({ at, action: 'entitlement.support_restored_test_only', reference, supportCaseId, previousEntitlementId: entitlement.id, entitlementId: regenerated.id })
      return { entitlement: regenerated, fixture: 'offline-revalidation-valid-for-24h' }
    })
  }

  expireEntitlementForTest(reference) {
    return this.#commit((s) => {
      const entitlement = s.entitlements[reference]
      if (!entitlement || entitlement.status !== 'active_test_only') return null
      entitlement.expiresAt = new Date(Date.now() - 1000).toISOString()
      entitlement.expiredAt = new Date().toISOString()
      s.orders[reference].expired_at = entitlement.expiredAt
      s.audit.push({ at: entitlement.expiredAt, action: 'entitlement.expired_test_fixture', reference, entitlementId: entitlement.id })
      return entitlement
    })
  }

  recordConsentEvent(event) {
    const allowed = new Set(['consent.granted', 'consent.withdrawn', 'page.view', 'checkout.started'])
    if (!allowed.has(event?.name) || Object.keys(event).some((key) => !['name', 'at', 'consent'].includes(key)) || (['page.view', 'checkout.started'].includes(event.name) && event.consent !== true)) return false
    return this.#commit((s) => { const id = randomUUID(); s.events[id] = { name: event.name, at: event.at ?? new Date().toISOString(), consent: Boolean(event.consent) }; return true })
  }

  createBackup(path) {
    const target = resolve(path)
    const rel = relative(this.#directory, target)
    const publicDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
    const publicRelative = relative(publicDirectory, target)
    if ((!rel.startsWith(`..${sep}`) && rel !== '..') || publicRelative === '' || (!publicRelative.startsWith(`..${sep}`) && publicRelative !== '..')) throw new Error('Backup must be outside ledger and public directories')
    copyFileSync(this.#dataPath, target)
    chmodSync(target, 0o600)
    return target
  }

  restoreBackup(path) {
    const source = resolve(path)
    const publicDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
    const publicRelative = relative(publicDirectory, source)
    if (publicRelative === '' || (!publicRelative.startsWith(`..${sep}`) && publicRelative !== '..')) throw new Error('Restore source must be outside the public directory')
    const data = JSON.parse(readFileSync(source, 'utf8'))
    this.#validate(data)
    this.#commit((state) => { for (const key of Object.keys(state)) delete state[key]; Object.assign(state, data); return true })
    return true
  }

  rollbackFromBackup(path) { return this.restoreBackup(path) }

  createSupportCase({ reference = null, category }) {
    const allowedCategories = new Set(['payment_status', 'access_status', 'refund_status', 'test_recovery'])
    if (!allowedCategories.has(category) || (reference && !this.#state.orders[reference])) return null
    return this.#commit((s) => {
      const at = new Date().toISOString()
      const id = nextId(s, 'support', 'ACC-SUP', true)
      const supportCase = { id, reference, category, status: 'OPEN_TEST_ONLY', createdAt: at }
      s.supportCases[id] = supportCase
      s.audit.push({ at, action: 'support_case.created_test_only', supportCaseId: id, reference, correlationId: reference ? s.orders[reference].auditCorrelationId : `TEST-AUD-${randomUUID()}` })
      return supportCase
    })
  }

  resolveSupportCase(id) {
    return this.#commit((s) => {
      const supportCase = s.supportCases[id]
      if (!supportCase) return null
      if (supportCase.status === 'RESOLVED_TEST_ONLY') return { supportCase, duplicate: true }
      const at = new Date().toISOString()
      supportCase.status = 'RESOLVED_TEST_ONLY'
      supportCase.resolvedAt = at
      s.audit.push({ at, action: 'support_case.resolved_test_only', supportCaseId: id, reference: supportCase.reference })
      return { supportCase, duplicate: false }
    })
  }

  markPaymentInitialized(reference, gatewayReference) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      const attempt = order && s.attempts[order.attemptId]
      if (!order || !attempt || order.status !== 'pending_payment' || gatewayReference !== reference) return null
      const at = new Date().toISOString()
      order.status = 'payment_initialized'
      order.initializedAt = at
      order.initialized_at = at
      order.gateway_status = 'INITIALIZED'
      attempt.status = 'initialized'
      attempt.gatewayReference = gatewayReference
      attempt.initializedAt = at
      s.audit.push({ at, action: 'payment.initialized', orderId: order.id, attemptId: attempt.id, reference, correlationId: order.auditCorrelationId })
      return order
    })
  }

  settle(reference, verifiedTransaction) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      if (!order) return null
      if (s.processedReferences[reference]) {
        if (s.processedReferences[reference] !== verifiedTransaction?.id) return null
        return { order, entitlement: s.entitlements[reference], fulfilment: s.fulfilments[reference], duplicate: true }
      }
      if (order.verification_status !== 'UNVERIFIED' || !['pending_payment', 'payment_initialized'].includes(order.status)) return null
      if (!verifiedTransaction || verifiedTransaction.status !== 'success' || verifiedTransaction.reference !== order.reference || verifiedTransaction.amount !== order.amount || String(verifiedTransaction.currency).toUpperCase() !== order.currency || typeof verifiedTransaction.id !== 'string' || !verifiedTransaction.id) return null
      if (Object.values(s.processedReferences).includes(verifiedTransaction.id)) return null
      const at = new Date().toISOString()
      const attempt = s.attempts[order.attemptId]
      order.status = 'paid_test_verified'
      order.verification_status = 'VERIFIED'
      order.gateway_status = 'SUCCESS'
      order.gateway_status_raw = verifiedTransaction.status
      order.verified_amount = verifiedTransaction.amount
      order.verified_currency = String(verifiedTransaction.currency).toUpperCase()
      order.verifiedAt = at
      order.verified_at = at
      order.finalizedAt = at
      order.processed_at = at
      order.finalizedOrderId = nextId(s, 'finalizedOrders', 'ACC-ORD', true)
      order.providerTransactionId = verifiedTransaction.id
      if (attempt) { attempt.status = 'verified'; attempt.verifiedAt = at }
      const entitlement = {
        id: nextId(s, 'entitlements', 'TEST-ACC-LIC'),
        orderId: order.finalizedOrderId,
        productCode: order.productCode,
        status: 'active_test_only',
        grantedAt: at,
        contentDelivered: false,
        lineage: [],
        offlineRevalidationUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      }
      const fulfilment = {
        id: nextId(s, 'fulfilments', 'TEST-ACC-C'),
        licenceId: entitlement.id,
        orderId: order.finalizedOrderId,
        status: 'TEST_RECORD_GENERATED',
        copyKind: 'metadata_only',
        contentDelivered: false,
        generatedAt: at,
        sourceAttribution: 'synthetic_local_fixture',
      }
      s.entitlements[reference] = entitlement
      entitlement.lineage.push(entitlement.id)
      s.fulfilments[reference] = fulfilment
      order.fulfilment_status = 'GENERATED'
      s.processedReferences[reference] = verifiedTransaction.id
      s.queue[reference] = { ...s.queue[reference], status: 'complete', completedAt: at }
      s.audit.push({ at, action: 'payment.verified', orderId: order.id, attemptId: order.attemptId, reference, entitlementId: entitlement.id, correlationId: order.auditCorrelationId })
      s.audit.push({ at, action: 'test.fulfilment_record.generated', orderId: order.id, reference, fulfilmentId: fulfilment.id, correlationId: order.auditCorrelationId })
      return { order, entitlement, fulfilment, duplicate: false }
    })
  }

  rejectVerification(reference, transaction, reason) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      if (!order || order.verification_status !== 'UNVERIFIED' || !['pending_payment', 'payment_initialized'].includes(order.status)) return null
      const at = new Date().toISOString()
      const rawStatus = typeof transaction?.status === 'string' ? transaction.status : null
      const mismatch = rawStatus === 'success'
      order.verification_status = 'REJECTED'
      order.gateway_status = mismatch ? 'MISMATCH' : 'FAILED'
      order.gateway_status_raw = rawStatus
      order.verified_amount = Number.isSafeInteger(transaction?.amount) ? transaction.amount : null
      order.verified_currency = typeof transaction?.currency === 'string' ? transaction.currency.toUpperCase() : null
      order.verification_rejected_at = at
      order.processed_at = at
      order.status = 'verification_rejected_test'
      const attempt = s.attempts[order.attemptId]
      if (attempt) { attempt.status = 'rejected'; attempt.rejectedAt = at }
      s.queue[reference] = { ...s.queue[reference], status: 'failed', failedAt: at, lastErrorReason: reason, nextAttemptAt: null }
      s.audit.push({ at, action: 'payment.verification_rejected_test_only', orderId: order.id, attemptId: order.attemptId, reference, reason, gatewayStatus: rawStatus, correlationId: order.auditCorrelationId })
      return order
    })
  }

  recordVerificationPending(reference, gatewayStatus) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      if (!order || order.verification_status !== 'UNVERIFIED') return null
      const at = new Date().toISOString()
      order.gateway_status = 'PENDING'
      order.gateway_status_raw = gatewayStatus
      order.last_verification_attempt_at = at
      s.audit.push({ at, action: 'payment.verification_pending_test_only', reference, gatewayStatus, correlationId: order.auditCorrelationId })
      return order
    })
  }

  recordVerificationUnavailable(reference) {
    return this.#commit((s) => {
      const order = s.orders[reference]
      if (!order || order.verification_status !== 'UNVERIFIED') return null
      order.gateway_status = 'UNAVAILABLE'
      order.gateway_status_raw = null
      const at = new Date().toISOString()
      order.last_verification_attempt_at = at
      s.audit.push({ at, action: 'payment.verification_unavailable_test_only', reference, correlationId: order.auditCorrelationId })
      return order
    })
  }

  retry(reference, reason = 'verification_unavailable') {
    return this.#commit((s) => {
      const q = s.queue[reference]
      if (!q || q.status === 'complete' || q.status === 'cancelled') return null
      q.attempts += 1
      q.status = q.attempts >= 5 ? 'failed' : 'retry'
      q.lastAttemptAt = new Date().toISOString()
      q.lastErrorReason = reason
      q.nextAttemptAt = q.status === 'retry' ? new Date(Date.now() + Math.min(60000, 1000 * (2 ** Math.min(q.attempts, 6)))).toISOString() : null
      s.audit.push({ at: q.lastAttemptAt, action: 'queue.retry', reference, reason, attempts: q.attempts, correlationId: s.orders[reference]?.auditCorrelationId })
      return q
    })
  }

  revoke(reference, reason = 'synthetic_test_refund') {
    return this.#commit((s) => {
      const order = s.orders[reference]
      const entitlement = s.entitlements[reference]
      if (order?.status === 'refunded_test_only' && entitlement?.status === 'revoked_test_only') return { order, entitlement, duplicate: true }
      if (!order || !entitlement || entitlement.status !== 'active_test_only') return null
      const at = new Date().toISOString()
      order.status = 'refunded_test_only'
      order.refundedAt = at
      order.refunded_at = at
      entitlement.status = 'revoked_test_only'
      entitlement.revokedAt = at
      s.queue[reference] = { ...s.queue[reference], status: 'cancelled', completedAt: at }
      s.audit.push({ at, action: 'entitlement.revoked_test_only', orderId: order.id, reference, reason, correlationId: order.auditCorrelationId })
      return { order, entitlement, duplicate: false }
    })
  }

  reconcile() {
    const orders = this.getAllOrders()
    const inconsistencies = orders.filter((order) => {
      if (order.status === 'paid_test_verified') return !this.#state.entitlements[order.reference] || !this.#state.processedReferences[order.reference] || !this.#state.fulfilments[order.reference]
      if (order.status === 'refunded_test_only') return this.#state.entitlements[order.reference]?.status !== 'revoked_test_only'
      return false
    }).map((order) => order.reference)
    return {
      orders: orders.length,
      pending: orders.filter((order) => ['pending_payment', 'payment_initialized'].includes(order.status)).length,
      paid: orders.filter((order) => order.status === 'paid_test_verified').length,
      revoked: orders.filter((order) => order.status === 'refunded_test_only').length,
      entitlements: Object.keys(this.#state.entitlements).length,
      fulfilmentRecords: Object.keys(this.#state.fulfilments).length,
      queueWaiting: Object.values(this.#state.queue).filter((queue) => ['waiting', 'retry'].includes(queue.status)).length,
      queueFailed: Object.values(this.#state.queue).filter((queue) => queue.status === 'failed').length,
      activeLicences: Object.values(this.#state.entitlements).filter((licence) => licence.status === 'active_test_only').length,
      revokedLicences: Object.values(this.#state.entitlements).filter((licence) => ['revoked_test_only', 'regenerated_test_only'].includes(licence.status)).length,
      auditActions: this.#state.audit.length,
      syntheticAttributedOrders: orders.filter((order) => order.sourceAttribution === 'synthetic_local_fixture').length,
      inconsistencies,
    }
  }
}
