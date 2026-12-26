export type CheckoutOrder = {
  reference: string
  status: 'PENDING' | 'CHECKOUT_READY' | 'VERIFIED' | 'FAILED' | 'REJECTED'
  amount: number
  currency: 'NGN'
  mode: 'test'
  accessStatus: 'NOT_CONFIGURED'
  testFulfilmentStatus?: 'NONE' | 'TEST_DELIVERY_READY'
}
export type CheckoutSession = { token: string; attempt: string; reference?: string }
export type CheckoutConfig = {
  enabled: boolean
  acceptingOrders: boolean
  mode: 'test'
  product: { code: string; amount: number; currency: string }
}

const SESSION_KEY = 'edge-acc-test-checkout'
const checkoutReference = /^(?:ACC-TEST-|ACC_TEST_)[A-Za-z0-9-]+$/

async function request(path: string, session?: CheckoutSession, method = 'GET', body?: object) {
  const response = await fetch('/api/checkout' + path, {
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: {
      ...(session
        ? { authorization: 'Bearer ' + session.token, 'idempotency-key': session.attempt }
        : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) {
    const error = new Error(
      response.status === 404
        ? 'Checkout session was not found. You can start another TEST attempt.'
        : response.status === 409
          ? 'This attempt already has different details or a completed payment. Check its status or start another TEST attempt.'
          : 'Checkout is temporarily unavailable. Retry the same attempt before starting another payment.',
    )
    Object.assign(error, { status: response.status })
    throw error
  }
  return response.json()
}

function orderOf(value: unknown): CheckoutOrder {
  const order = value as CheckoutOrder
  if (
    !order ||
    !checkoutReference.test(order.reference) ||
    !['PENDING', 'CHECKOUT_READY', 'VERIFIED', 'FAILED', 'REJECTED'].includes(order.status) ||
    order.mode !== 'test' ||
    order.amount !== 750000 ||
    order.currency !== 'NGN' ||
    order.accessStatus !== 'NOT_CONFIGURED' ||
    (order.testFulfilmentStatus !== undefined &&
      order.testFulfilmentStatus !== 'NONE' &&
      (order.testFulfilmentStatus !== 'TEST_DELIVERY_READY' || order.status !== 'VERIFIED'))
  )
    throw new Error('Unexpected checkout status. Contact purchase support.')
  return order
}

export async function checkoutConfig(): Promise<CheckoutConfig> {
  const config = (await request('/config')) as Omit<CheckoutConfig, 'acceptingOrders'> & {
    acceptingOrders?: boolean
  }
  if (
    config.mode !== 'test' ||
    typeof config.enabled !== 'boolean' ||
    (config.acceptingOrders !== undefined && typeof config.acceptingOrders !== 'boolean') ||
    config.product?.code !== 'ACC-E1' ||
    config.product.amount !== 750000 ||
    config.product.currency !== 'NGN'
  )
    throw new Error('Checkout configuration is unavailable')
  return { ...config, acceptingOrders: config.enabled && (config.acceptingOrders ?? true) }
}

export function readCheckoutSession(): CheckoutSession | null {
  const value = sessionStorage.getItem(SESSION_KEY)
  if (!value) return null
  const session = JSON.parse(value) as CheckoutSession
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(session.token) ||
    !/^[A-Za-z0-9_-]{8,128}$/.test(session.attempt) ||
    (session.reference && !checkoutReference.test(session.reference))
  )
    throw new Error('Invalid local checkout session')
  return session
}

export function startCheckoutSession(): CheckoutSession {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
  const session = { token, attempt: crypto.randomUUID() }
  // Save credentials before creating an order so an interrupted request can be recovered.
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export function clearCheckoutSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

export async function createCheckout(
  session: CheckoutSession,
  buyer: { name: string; email: string },
) {
  const order = orderOf(
    await request('/orders', session, 'POST', { ...buyer, productCode: 'ACC-E1' }),
  )
  const updated = { ...session, reference: order.reference }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated))
  return { order, session: updated }
}

export async function recoverCheckout(session: CheckoutSession) {
  return orderOf(
    await request(
      session.reference ? '/orders/' + session.reference : '/attempts/' + session.attempt,
      session,
    ),
  )
}

export async function verifyCheckout(session: CheckoutSession) {
  if (!session.reference) throw new Error('No order is ready to verify')
  return orderOf(await request('/orders/' + session.reference + '/verify', session, 'POST'))
}

export async function initializeCheckout(session: CheckoutSession) {
  if (!session.reference) throw new Error('No order is ready for checkout')
  const result = await request('/orders/' + session.reference + '/initialize', session, 'POST')
  const url = new URL(result.authorizationUrl)
  if (url.origin !== 'https://checkout.paystack.com' || url.username || url.password)
    throw new Error('Unexpected payment destination')
  return url.href
}
