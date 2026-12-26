import { createServer } from 'node:http'
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep, extname } from 'node:path'
import { validWebhook } from './paystack.mjs'

const hash = (value) => createHash('sha256').update(value).digest('hex')
const stagingCookie = '__Host-acc-staging'
const generatedReference = /^(?:ACC-TEST-|ACC_TEST_)[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const PRODUCT = Object.freeze({
  code: 'ACC-E1',
  name: 'The Art of Clinical Conversations',
  amount: 750000,
  currency: 'NGN',
})
const terminal = (order) => ['VERIFIED', 'FAILED', 'REJECTED'].includes(order.status)
const publicOrder = (order) => ({
  reference: order.reference,
  status: order.status,
  amount: order.amount,
  currency: order.currency,
  mode: 'test',
  accessStatus: 'NOT_CONFIGURED',
  testFulfilmentStatus: order.test_fulfilment_ready ? 'TEST_DELIVERY_READY' : 'NONE',
  verifiedAt: order.verified_at,
})
const fail = (status, message) => Object.assign(new Error(message), { status })
const send = (response, status, body) => {
  response.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  })
  response.end(JSON.stringify(body))
}

function sendStagingSignIn(response, status, message = '') {
  response.writeHead(status, { 'content-type': 'text/html; charset=utf-8' })
  response.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ACC TEST staging sign-in</title>
</head>
<body>
  <main>
    <h1>ACC TEST staging sign-in</h1>
    ${message ? `<p role="alert">${message}</p>` : ''}
    <form method="post" action="/staging-sign-in">
      <label for="staging-password">Staging password</label>
      <input id="staging-password" name="password" type="password" autocomplete="current-password" required>
      <button type="submit">Sign in</button>
    </form>
  </main>
</body>
</html>`)
}

function withinRateLimit(request, windows, limit) {
  const ip = request.socket.remoteAddress
  const now = Date.now()
  for (const [key, window] of windows) if (window.until <= now) windows.delete(key)
  const window = windows.get(ip) ?? { until: now + 60000, count: 0 }
  if (window.count >= limit) return false
  window.count++
  windows.set(ip, window)
  return true
}

async function bodyOf(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 8192) throw fail(413, 'Request too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function bearer(request) {
  const token = request.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
  if (!token) throw fail(401, 'Checkout session required')
  return token
}

function owns(order, token) {
  const supplied = Buffer.from(hash(token), 'hex')
  const expected = Buffer.from(order.token_hash, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export function createCheckoutServer({
  store,
  gateway,
  appUrl,
  enabled = false,
  intakePaused = false,
  secretKey,
  signingSecret,
  staticDirectory,
  stagingPassword,
  workerInterval = 1000,
}) {
  const appOrigin = new URL(appUrl).origin
  const acceptingOrders = enabled && !intakePaused
  const stagingSession = stagingPassword && hash('checkout-staging-session:' + stagingPassword)
  const stagingAuthorization =
    stagingPassword && hash('Basic ' + Buffer.from('checkout:' + stagingPassword).toString('base64'))
  const initialization = new Map()
  const verification = new Map()
  const rateWindows = new Map()
  const signInWindows = new Map()
  let busy = false
  let closed = false

  function setStagingSession(response) {
    response.setHeader(
      'Set-Cookie',
      stagingCookie + '=' + stagingSession + '; Path=/; Secure; HttpOnly; SameSite=Lax',
    )
  }

  async function stagingSignIn(request, response) {
    if (!stagingSession) throw fail(404, 'Not found')
    response.setHeader('Cache-Control', 'private, no-store')
    response.setHeader('Referrer-Policy', 'same-origin')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    )
    if (request.method === 'GET') return sendStagingSignIn(response, 200)
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST')
      throw fail(405, 'Method not allowed')
    }
    if (request.headers.origin !== appOrigin) throw fail(403, 'Invalid request origin')
    if (!withinRateLimit(request, signInWindows, 10)) {
      response.setHeader('Retry-After', '60')
      return sendStagingSignIn(response, 429, 'Too many attempts. Wait a minute before retrying.')
    }
    if (request.headers['content-type']?.split(';', 1)[0].trim() !== 'application/x-www-form-urlencoded')
      throw fail(415, 'Use the staging sign-in form')
    const form = new URLSearchParams((await bodyOf(request)).toString('utf8'))
    const password = form.get('password') ?? ''
    const supplied = hash('checkout-staging-session:' + password)
    if (!timingSafeEqual(Buffer.from(supplied), Buffer.from(stagingSession)))
      return sendStagingSignIn(response, 401, 'The staging password was incorrect.')
    setStagingSession(response)
    response.writeHead(303, { location: '/checkout' })
    response.end()
  }

  async function verify(reference, actor) {
    if (verification.has(reference)) return verification.get(reference)
    const work = (async () => {
      const order = await store.get(reference)
      if (!order || terminal(order)) return order
      const transaction = await gateway.verifyOrder(reference)
      return store.recordResult(reference, transaction, actor)
    })()
    verification.set(reference, work)
    try {
      return await work
    } finally {
      verification.delete(reference)
    }
  }

  async function processJob() {
    if (busy || closed || !enabled) return
    busy = true
    try {
      const job = await store.takeJob()
      if (job) {
        let retry = true
        try {
          const order = await verify(job.reference, 'webhook-worker')
          retry = !order || !terminal(order)
        } catch {
          /* Persist retry without raw provider data. */
        }
        await store.finishJob(job, retry)
      }
    } catch {
      /* Durable leased jobs are retried after recovery. */
    } finally {
      busy = false
    }
  }

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', appOrigin)
      const isWebhook = request.method === 'POST' && url.pathname === '/api/checkout/webhook'
      const isHealthCheck = request.method === 'GET' && url.pathname === '/api/checkout/health'
      if (stagingSession) response.setHeader('X-Robots-Tag', 'noindex')
      if (url.pathname === '/staging-sign-in') return await stagingSignIn(request, response)
      if (stagingSession) {
        if (!isWebhook && !isHealthCheck) {
          const cookie = request.headers.cookie?.match(
            /(?:^|;\s*)__Host-acc-staging=([a-f0-9]{64})(?:;|$)/,
          )?.[1]
          const hasSession =
            cookie && timingSafeEqual(Buffer.from(cookie), Buffer.from(stagingSession))
          if (!hasSession) {
            const authorization = request.headers.authorization ?? ''
            if (authorization.startsWith('Basic ') && !withinRateLimit(request, signInWindows, 10)) {
              response.setHeader('Retry-After', '60')
              throw fail(429, 'Too many sign-in attempts; wait a minute before retrying')
            }
            const supplied = hash(authorization)
            if (!timingSafeEqual(Buffer.from(supplied), Buffer.from(stagingAuthorization))) {
              response.setHeader('WWW-Authenticate', 'Basic realm="ACC TEST staging", charset="UTF-8"')
              throw fail(401, 'Tester sign-in required')
            }
            setStagingSession(response)
          }
        }
      }
      if (request.method === 'GET' && url.pathname === '/api/checkout/config')
        return send(response, 200, {
          enabled,
          acceptingOrders,
          mode: 'test',
          product: PRODUCT,
          deliveryReady: false,
        })
      if (isHealthCheck) {
        if (store) await store.pool.query('SELECT 1')
        return send(response, 200, {
          ok: true,
          mode: 'paystack-test-checkout',
          enabled,
          acceptingOrders,
          deliveryReady: false,
        })
      }
      if (url.pathname.startsWith('/api/checkout/')) {
        if (!enabled) throw fail(503, 'TEST checkout is not enabled')
        if (!isWebhook && request.headers.origin && request.headers.origin !== appOrigin)
          throw fail(403, 'Invalid request origin')
        if (!isWebhook && request.method === 'POST' && !withinRateLimit(request, rateWindows, 60))
          throw fail(429, 'Too many requests; wait a minute before retrying')
        if (request.method === 'POST' && url.pathname === '/api/checkout/orders') {
          if (!acceptingOrders) throw fail(503, 'New TEST checkout attempts are paused')
          const token = bearer(request)
          let body
          try {
            body = JSON.parse((await bodyOf(request)).toString('utf8'))
          } catch (error) {
            if (error.status) throw error
            throw fail(400, 'Invalid checkout details')
          }
          if (
            !body ||
            Object.keys(body).some((key) => !['name', 'email', 'productCode'].includes(key)) ||
            body.productCode !== PRODUCT.code ||
            typeof body.name !== 'string' ||
            !body.name.trim() ||
            body.name.length > 120 ||
            typeof body.email !== 'string' ||
            body.email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
          )
            throw fail(400, 'Enter valid buyer details and the ACC product')
          const idempotencyKey = request.headers['idempotency-key']
          if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey))
            throw fail(400, 'Checkout attempt identifier required')
          const name = body.name.trim()
          const email = body.email.trim().toLowerCase()
          const requestHash = hash(JSON.stringify({ name, email, product: PRODUCT.code }))
          const result = await store.create({
            reference: 'ACC-TEST-' + randomUUID(),
            tokenHash: hash(token),
            idempotencyKey,
            requestHash,
            name,
            email,
          })
          if (!owns(result.order, token) || result.order.request_hash !== requestHash)
            throw fail(409, 'This checkout attempt already has different details')
          return send(response, result.created ? 201 : 200, publicOrder(result.order))
        }
        if (isWebhook) {
          const raw = await bodyOf(request)
          if (!validWebhook(raw, request.headers, { secretKey, signingSecret }))
            throw fail(401, 'Invalid webhook signature')
          let event
          try {
            event = JSON.parse(raw)
          } catch {
            throw fail(400, 'Invalid webhook event')
          }
          if (event?.event !== 'charge.success' || event.data?.domain !== 'test')
            return send(response, 200, { accepted: false })
          const reference = event.data.reference
          const order = typeof reference === 'string' && (await store.get(reference))
          if (!order) {
            console.warn(JSON.stringify({
              event: 'checkout.webhook.rejected',
              reason: 'unknown_order_reference',
              ...(typeof reference === 'string' && generatedReference.test(reference)
                ? { referenceFingerprint: hash(reference) }
                : {}),
            }))
            throw fail(404, 'Unknown order')
          }
          await store.enqueue(order.reference)
          return send(response, 200, { accepted: true })
        }
        const attempt = url.pathname.match(/^\/api\/checkout\/attempts\/([A-Za-z0-9_-]{8,128})$/)
        if (request.method === 'GET' && attempt) {
          const token = bearer(request)
          const order = await store.getAttempt(attempt[1])
          if (!order || !owns(order, token)) throw fail(404, 'Checkout session not found')
          return send(response, 200, publicOrder(order))
        }
        const match = url.pathname.match(
          /^\/api\/checkout\/orders\/((?:ACC-TEST-|ACC_TEST_)[A-Za-z0-9-]+)(?:\/(initialize|verify))?$/,
        )
        if (match) {
          const token = bearer(request)
          const order = await store.get(match[1])
          if (!order || !owns(order, token)) throw fail(404, 'Checkout session not found')
          if (request.method === 'GET' && !match[2]) return send(response, 200, publicOrder(order))
          if (request.method === 'POST' && match[2] === 'verify') {
            await store.enqueue(order.reference)
            try {
              const verified = await verify(order.reference, 'buyer-session')
              return send(response, terminal(verified) ? 200 : 202, publicOrder(verified))
            } catch {
              throw fail(
                503,
                'Verification is temporarily unavailable; the same order can be checked again',
              )
            }
          }
          if (request.method === 'POST' && match[2] === 'initialize') {
            if (!acceptingOrders) throw fail(503, 'Opening TEST payment is paused')
            if (terminal(order)) throw fail(409, 'This order cannot start another payment')
            if (order.authorization_url)
              return send(response, 200, {
                authorizationUrl: order.authorization_url,
                order: publicOrder(order),
              })
            if (!initialization.has(order.reference)) {
              initialization.set(
                order.reference,
                (async () => {
                  return store.initialize(order.reference, (lockedOrder) =>
                    gateway.initializeOrder(lockedOrder, appOrigin + '/checkout'),
                  )
                })(),
              )
            }
            try {
              return send(response, 200, {
                authorizationUrl: await initialization.get(order.reference),
                order: publicOrder(await store.get(order.reference)),
              })
            } catch {
              throw fail(503, 'Could not open TEST payment; retry this checkout attempt')
            } finally {
              initialization.delete(order.reference)
            }
          }
        }
        throw fail(404, 'Checkout route not found')
      }
      if (request.method === 'GET' && staticDirectory) {
        const root = resolve(staticDirectory)
        let path = resolve(root, '.' + decodeURIComponent(url.pathname))
        if (path !== root && !path.startsWith(root + sep)) throw fail(404, 'Not found')
        if (!existsSync(path) || !statSync(path).isFile()) path = resolve(root, 'index.html')
        if (!existsSync(path)) throw fail(404, 'Frontend build not available')
        const types = {
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.svg': 'image/svg+xml',
          '.woff2': 'font/woff2',
          '.png': 'image/png',
        }
        response.writeHead(200, {
          'content-type': types[extname(path)] ?? 'application/octet-stream',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'cache-control': stagingSession ? 'private, no-store' : 'no-cache',
        })
        return response.end(readFileSync(path))
      }
      throw fail(404, 'Not found')
    } catch (error) {
      send(response, error.status ?? 503, {
        error: error.status ? error.message : 'Checkout temporarily unavailable',
      })
    }
  })
  const timer = setInterval(processJob, workerInterval)
  timer.unref()
  server.on('close', () => {
    closed = true
    clearInterval(timer)
  })
  return server
}
