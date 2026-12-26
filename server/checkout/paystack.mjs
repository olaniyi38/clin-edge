import { createHmac, timingSafeEqual } from 'node:crypto'
import { PaystackTestAdapter, validatePaystackSignature } from '../paystack.mjs'

export class CheckoutGateway extends PaystackTestAdapter {
  async initializeOrder(order, callbackUrl) {
    const response = await this.fetchImpl(this.baseUrl + '/transaction/initialize', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { authorization: 'Bearer ' + this.secretKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        email: order.buyer_email,
        reference: order.reference,
        amount: order.amount,
        currency: order.currency,
        callback_url: callbackUrl,
      }),
    })
    const result = await response.json()
    if (!response.ok || result?.status !== true || result.data?.reference !== order.reference)
      throw new Error('Checkout initialization unavailable')
    let url
    try {
      url = new URL(result.data.authorization_url)
    } catch {
      throw new Error('Invalid checkout destination')
    }
    if (url.origin !== 'https://checkout.paystack.com' || url.username || url.password)
      throw new Error('Invalid checkout destination')
    return url.href
  }

  async verifyOrder(reference) {
    const response = await this.fetchImpl(
      this.baseUrl + '/transaction/verify/' + encodeURIComponent(reference),
      {
        headers: { authorization: 'Bearer ' + this.secretKey },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      },
    )
    const result = await response.json()
    const data = result?.data
    if (
      !response.ok ||
      result.status !== true ||
      !data ||
      typeof data.reference !== 'string' ||
      typeof data.status !== 'string' ||
      !Number.isSafeInteger(data.amount) ||
      typeof data.currency !== 'string' ||
      !((typeof data.id === 'string' && data.id.length > 0) || (Number.isSafeInteger(data.id) && data.id > 0))
    )
      throw new Error('Verification unavailable')
    return {
      id: String(data.id),
      reference: data.reference,
      amount: data.amount,
      currency: data.currency,
      status: data.status,
      domain: data.domain,
    }
  }
}

export function validWebhook(
  raw,
  headers,
  { secretKey, signingSecret },
  now = Math.floor(Date.now() / 1000),
) {
  const header = headers['paystack-signature']
  if (!header) return !signingSecret && validatePaystackSignature(raw, headers['x-paystack-signature'], secretKey)
  // Never fall back to the legacy header when a new-format signature is present.
  if (typeof header !== 'string' || !signingSecret?.startsWith('whsec_')) return false
  let timestamp
  const signatures = []
  for (const part of header.split(',')) {
    const split = part.indexOf('=')
    if (split < 0) continue
    const key = part.slice(0, split).trim()
    const value = part.slice(split + 1).trim()
    if (key === 't') {
      if (timestamp !== undefined || !/^\d+$/.test(value)) return false
      timestamp = Number(value)
    }
    if (key === 'v1' && /^whk_[A-Za-z0-9_-]+:[a-f0-9]{128}$/.test(value))
      signatures.push(value.slice(value.indexOf(':') + 1))
  }
  if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > 300) return false
  const expected = createHmac('sha512', signingSecret)
    .update(String(timestamp) + '.')
    .update(raw)
    .digest()
  return signatures.some(
    (signature) =>
      /^[a-f0-9]{128}$/.test(signature) && timingSafeEqual(expected, Buffer.from(signature, 'hex')),
  )
}
