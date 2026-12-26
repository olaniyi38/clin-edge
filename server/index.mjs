import { createAccTestServer } from './app.mjs'
import { TestLedger } from './store.mjs'

if (process.env.ACC_TEST_MODE !== 'true') {
  console.error('Refusing to start: set ACC_TEST_MODE=true to enable the local test-only backend.')
  process.exit(1)
}

const port = Number(process.env.ACC_TEST_PORT ?? 8787)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('ACC_TEST_PORT must be a valid TCP port.')
  process.exit(1)
}

let ledger
try {
  ledger = new TestLedger()
} catch (error) {
  console.error(`Refusing to start local test backend: ${error.message}`)
  process.exit(1)
}
let server
try {
  server = createAccTestServer({ ledger })
} catch (error) {
  ledger.close()
  console.error(`Refusing to start local test backend: ${error.message}`)
  process.exit(1)
}
server.listen(port, '127.0.0.1', () => {
  console.log(`ACC test-only backend listening at http://127.0.0.1:${port}`)
  console.log(`Durable synthetic ledger only; Paystack test adapter ${process.env.PAYSTACK_TEST_SANDBOX === 'true' ? 'explicitly enabled' : 'disabled'}.`)
})
const shutdown = () => server.close(() => { ledger.close(); process.exit(0) })
server.on('error', (error) => {
  ledger.close()
  console.error(`Local test backend stopped: ${error.code ?? 'startup error'}`)
  process.exit(1)
})
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
