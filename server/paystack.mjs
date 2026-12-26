import { createHmac, timingSafeEqual } from 'node:crypto'

/** Validate Paystack's SHA-512 HMAC over the exact raw request bytes. */
export function validatePaystackSignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || !signature || !secret) return false
  const expected = createHmac('sha512', secret).update(rawBody).digest('hex')
  const supplied = String(signature).trim().toLowerCase()
  if (!/^[a-f0-9]{128}$/.test(supplied)) return false
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(supplied, 'hex'))
}

/** Fail-closed default when test credentials and explicit sandbox opt-in are absent. */
export class UnconfiguredPaystackVerifier {
  async verifyTransaction() {
    throw new Error('Paystack authoritative verification is not configured')
  }
}

/** Test-host-only adapter. Construction requires an explicit sandbox opt-in and sk_test key. */
export class PaystackTestAdapter {
  constructor({ secretKey = process.env.PAYSTACK_TEST_SECRET_KEY, sandboxOptIn = process.env.PAYSTACK_TEST_SANDBOX === 'true', fetchImpl = fetch } = {}) {
    if (!sandboxOptIn || typeof secretKey !== 'string' || !/^sk_test_[A-Za-z0-9]+$/.test(secretKey)) {
      throw new Error('Paystack test adapter requires PAYSTACK_TEST_SANDBOX=true and a valid sk_test_ key')
    }
    this.secretKey = secretKey
    this.fetchImpl = fetchImpl
    this.baseUrl = 'https://api.paystack.co'
  }

  async #request(path, body) {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${this.secretKey}`, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(8000), redirect: 'error',
    })
    const result = await response.json()
    if (!response.ok || result?.status !== true) throw new Error('Paystack test request failed')
    return result.data
  }

  async initializeTransaction({ email, reference, amount, currency }) {
    if (typeof email !== 'string' || !email.includes('@')) throw new Error('A synthetic test email is required')
    const data = await this.#request('/transaction/initialize', { email, reference, amount, currency })
    if (!data || typeof data.authorization_url !== 'string' || typeof data.reference !== 'string' || data.reference !== reference) throw new Error('Invalid Paystack test initialization response')
    let authorizationUrl
    try { authorizationUrl = new URL(data.authorization_url) } catch { throw new Error('Invalid Paystack test checkout URL') }
    if (authorizationUrl.protocol !== 'https:' || authorizationUrl.hostname !== 'checkout.paystack.com') throw new Error('Paystack test checkout URL host is not allowed')
    return { authorizationUrl: data.authorization_url, reference: data.reference }
  }

  async verifyTransaction(reference) {
    const data = await this.#request(`/transaction/verify/${encodeURIComponent(reference)}`)
    if (!data || typeof data.id !== 'number' || typeof data.reference !== 'string' || !Number.isInteger(data.amount) || typeof data.currency !== 'string' || typeof data.status !== 'string') throw new Error('Invalid Paystack test verification response')
    return { id: String(data.id), reference: data.reference, amount: data.amount, currency: data.currency, status: data.status }
  }
}
