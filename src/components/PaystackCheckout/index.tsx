import { useEffect, useRef, useState } from 'react'
import type { CheckoutOrder, CheckoutSession } from '../../services/checkout'
import {
  checkoutConfig,
  clearCheckoutSession,
  createCheckout,
  initializeCheckout,
  readCheckoutSession,
  recoverCheckout,
  startCheckoutSession,
  verifyCheckout,
} from '../../services/checkout'
import styles from './style.module.css'

const descriptions: Record<CheckoutOrder['status'], string> = {
  PENDING: 'This TEST order is awaiting payment or verification. No book access has been granted.',
  CHECKOUT_READY: 'Your TEST order is ready. Continue to Paystack to use its test payment details.',
  VERIFIED:
    'TEST payment verified by the server. Protected reading access is not connected yet; no book has been delivered.',
  FAILED:
    'The provider confirmed this TEST payment failed or was reversed. No book access has been granted.',
  REJECTED:
    'The server could not accept the transaction details for this TEST order. No book access has been granted. Contact purchase support.',
}

export function PaystackCheckout({
  buyer,
  onAvailabilityChange,
}: {
  buyer: { name: string; email: string } | null
  onAvailabilityChange: (enabled: boolean) => void
}) {
  const [enabled, setEnabled] = useState(false)
  const [acceptingOrders, setAcceptingOrders] = useState(false)
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [order, setOrder] = useState<CheckoutOrder | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    let active = true
    let configured = false
    const load = async () => {
      try {
        const config = await checkoutConfig()
        if (!active) return
        setEnabled(config.enabled)
        setAcceptingOrders(config.acceptingOrders)
        onAvailabilityChange(config.acceptingOrders)
        if (!config.enabled) return
        configured = true
        const saved = readCheckoutSession()
        if (!saved) {
          if (
            new URLSearchParams(location.search).has('reference') ||
            new URLSearchParams(location.search).has('trxref')
          )
            setNotice(
              'Return to the same browser tab used to start checkout, or contact purchase support. This return URL cannot prove payment.',
            )
          return
        }
        setSession(saved)
        const restored = await recoverCheckout(saved)
        if (!active) return
        const recovered = { ...saved, reference: restored.reference }
        setSession(recovered)
        setOrder(restored)
        const returnedReference =
          new URLSearchParams(location.search).get('reference') ??
          new URLSearchParams(location.search).get('trxref')
        if (returnedReference && returnedReference !== restored.reference) {
          setNotice(
            'This payment return does not match your checkout session. Check the original order or contact support.',
          )
          return
        }
        if (returnedReference && !['VERIFIED', 'FAILED', 'REJECTED'].includes(restored.status)) {
          setBusy(true)
          try {
            const verified = await verifyCheckout(recovered)
            if (active) setOrder(verified)
          } finally {
            if (active) setBusy(false)
          }
        }
      } catch (failure) {
        if (!active) return
        if ((failure as { status?: number }).status === 404)
          setNotice(
            'No order has been found for this saved TEST attempt. Review your buyer details to retry, or start a different attempt.',
          )
        else if (configured)
          setError('Could not restore checkout. Keep this tab open and check the same order again.')
      }
    }
    void load()
    return () => {
      active = false
      mounted.current = false
    }
  }, [onAvailabilityChange])

  const run = async (operation: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await operation()
    } catch (failure) {
      if (mounted.current)
        setError(
          failure instanceof Error
            ? failure.message
            : 'Checkout is unavailable. Retry this attempt.',
        )
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const openPayment = () =>
    run(async () => {
      let current = session
      if (!current) {
        current = startCheckoutSession()
        setSession(current)
      }
      if (!order) {
        if (!buyer) throw new Error('Review valid buyer details before continuing.')
        const created = await createCheckout(current, buyer)
        current = created.session
        setSession(current)
        setOrder(created.order)
      }
      const url = await initializeCheckout(current)
      window.location.assign(url)
    })

  const checkPayment = () =>
    run(async () => {
      if (session?.reference) setOrder(await verifyCheckout(session))
    })

  const reset = () => {
    try {
      clearCheckoutSession()
      setSession(null)
      setOrder(null)
      setError('')
      setNotice('Start a new TEST attempt only if you do not need to recover the previous one.')
    } catch {
      setError(
        'Your browser is blocking checkout session storage. Enable it before starting a payment.',
      )
    }
  }

  if (!enabled)
    return (
      <div className={styles.panel}>
        <button className="button button-disabled" disabled>
          Checkout unavailable
        </button>
        <p>TEST checkout is not connected on this site yet. No payment can be made here.</p>
      </div>
    )
  const canPay =
    acceptingOrders &&
    ((!order && Boolean(buyer)) || order?.status === 'PENDING' || order?.status === 'CHECKOUT_READY')
  const orderDescription =
    order?.testFulfilmentStatus === 'TEST_DELIVERY_READY'
      ? 'TEST payment verified by the server. Your TEST entitlement is ready. Protected book access is unavailable in this environment.'
      : order && descriptions[order.status]
  return (
    <section className={styles.panel} aria-labelledby="test-payment-title" aria-busy={busy}>
      <h3 id="test-payment-title">Paystack TEST checkout</h3>
      <p>
        Use example buyer details and Paystack test payment details only. No real payment or book
        delivery is available.
      </p>
      {!acceptingOrders && (
        <p role="status">New TEST payments are paused. You can still check an existing order.</p>
      )}
      {order && (
        <div className={styles.order}>
          <p className={styles.reference}>Reference: {order.reference}</p>
          <p role="status">{orderDescription}</p>
        </div>
      )}
      {order && (
        <p>
          This order keeps its original buyer details. Start a different attempt to change them.
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className="button button-green"
          disabled={busy || !canPay}
          onClick={openPayment}
        >
          {busy
            ? 'Checking checkout…'
            : order
              ? 'Continue TEST payment'
              : 'Continue to Paystack TEST'}
        </button>
        {order && (
          <button
            type="button"
            className="button button-outline"
            disabled={busy}
            onClick={checkPayment}
          >
            Check payment status
          </button>
        )}
      </div>
      {acceptingOrders && !buyer && !order && <p>Review your name and email above to prepare a TEST order.</p>}
      {acceptingOrders && (session || error) && (
        <button className={styles.reset} type="button" disabled={busy} onClick={reset}>
          Start a different TEST attempt
        </button>
      )}
    </section>
  )
}
