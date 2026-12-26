import { resolve } from 'node:path'
import { CheckoutStore } from './store.mjs'
import { CheckoutGateway } from './paystack.mjs'
import { createCheckoutServer } from './app.mjs'

const enabled = process.env.CHECKOUT_ENABLED === 'true'
const intakePaused = process.env.CHECKOUT_INTAKE_PAUSED === 'true'
const secretKey = process.env.PAYSTACK_TEST_SECRET_KEY
const signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET
const stagingPassword = process.env.CHECKOUT_STAGING_PASSWORD
const appUrl = process.env.PUBLIC_APP_URL ?? 'http://localhost:5173'
const port = Number(process.env.PORT ?? process.env.CHECKOUT_PORT ?? 8788)
let store
try {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid checkout port')
  if (process.env.RENDER && (stagingPassword?.length ?? 0) < 32)
    throw new Error('CHECKOUT_STAGING_PASSWORD must contain at least 32 characters on Render')
  const origin = new URL(appUrl)
  if (
    origin.origin !== appUrl ||
    (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname))
  )
    throw new Error(
      'PUBLIC_APP_URL must be an HTTPS origin or local development origin, without a trailing slash',
    )
  const gateway = enabled ? new CheckoutGateway({ secretKey, sandboxOptIn: true }) : null
  if (enabled) {
    store = CheckoutStore.connect(process.env.DATABASE_URL)
    await store.migrate()
  }
  const server = createCheckoutServer({
    store,
    gateway,
    enabled,
    intakePaused,
    appUrl,
    secretKey,
    signingSecret,
    stagingPassword,
    staticDirectory: resolve('dist'),
  })
  server.listen(port, process.env.RENDER ? '0.0.0.0' : '127.0.0.1', () =>
    console.log(
      'Checkout server ready on port ' +
        port +
        ' (TEST payments ' +
        (enabled ? 'enabled' : 'disabled') +
        '; delivery unavailable)',
    ),
  )
  const stop = () =>
    server.close(async () => {
      await store?.close()
      process.exit(0)
    })
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  server.on('error', async () => {
    console.error('Checkout server could not listen')
    await store?.close()
    process.exit(1)
  })
} catch (error) {
  const reason = error.message.startsWith('CHECKOUT_STAGING_PASSWORD')
    ? error.message
    : error.message.includes('key')
      ? 'a valid TEST key is required'
      : 'check the server environment and database connection'
  console.error('Checkout startup failed: ' + reason)
  await store?.close()
  process.exit(1)
}
