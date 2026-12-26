import { useRef, useState, type FormEvent } from 'react'
import { PageFrame } from '../../components/PageFrame'
import { accProduct } from '../../content/accProduct'
import { PaystackCheckout } from '../../components/PaystackCheckout'
import styles from './style.module.css'

const callbackMessages: Record<string, string> = {
  success:
    'A browser return reported success. This return is not verified payment; use the server status below. No purchase or access is confirmed by this URL.',
  pending:
    'Payment status is pending. Do not retry or treat this page as confirmation; server-side verification is required. No entitlement or content access is created here.',
  failed:
    'The browser return reported a failed payment. No entitlement or content access is created here.',
  cancelled: 'The checkout return was cancelled. No entitlement or content access is created here.',
}

type BuyerDetails = { name: string; email: string }
type BuyerError = { field: keyof BuyerDetails; message: string }

export function CheckoutPage() {
  const callbackState = new URLSearchParams(location.search).get('status')?.toLowerCase()
  const callbackMessage = callbackState
    ? (callbackMessages[callbackState] ??
      'The checkout return status is not recognised. No entitlement or content access is created here.')
    : null
  const [buyer, setBuyer] = useState<BuyerDetails | null>(null)
  const [checkoutAvailable, setCheckoutAvailable] = useState(false)
  const hasPaymentReturn = Boolean(
    callbackState ||
      new URLSearchParams(location.search).has('reference') ||
      new URLSearchParams(location.search).has('trxref'),
  )
  const [errors, setErrors] = useState<BuyerError[]>([])
  const errorSummary = useRef<HTMLDivElement>(null)
  const errorFor = (field: keyof BuyerDetails) =>
    errors.find((error) => error.field === field)?.message

  const reviewDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const details = {
      name: String(form.get('name') ?? '').trim(),
      email: String(form.get('email') ?? '').trim(),
    }
    const nextErrors: BuyerError[] = []
    if (!details.name) nextErrors.push({ field: 'name', message: 'Enter your name.' })
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email))
      nextErrors.push({ field: 'email', message: 'Enter a valid email address.' })
    setErrors(nextErrors)
    setBuyer(nextErrors.length ? null : details)
    if (nextErrors.length) requestAnimationFrame(() => errorSummary.current?.focus())
  }

  const clearReview = () => {
    setErrors([])
    setBuyer(null)
  }

  return (
    <PageFrame
      eyebrow="ACC · Digital edition"
      title="Review your ACC digital edition."
      intro={
        checkoutAvailable
          ? 'Try the ACC checkout in Paystack TEST mode. Use example details only. Real purchases and protected delivery are not open yet.'
          : 'Check the product and review buyer details. Purchases are not open yet; payment is disabled unless the TEST service is connected.'
      }
    >
      <section className={'content-section wrap ' + styles.content}>
        {callbackMessage && (
          <div className="status-banner" role="status">
            <strong>Browser return · not authoritative</strong>
            <p>{callbackMessage}</p>
          </div>
        )}
        <div className={styles.layout}>
          <aside className={styles.summary} aria-labelledby="checkout-summary-title">
            <p className="eyebrow">Your digital edition</p>
            <h2 id="checkout-summary-title">{accProduct.name}</h2>
            <dl className={styles.facts}>
              <div>
                <dt>Format</dt>
                <dd>{accProduct.format}</dd>
              </div>
              <div>
                <dt>Use</dt>
                <dd>Individual personal use</dd>
              </div>
              <div>
                <dt>Stated founding price</dt>
                <dd className={styles.price}>{accProduct.price}</dd>
              </div>
            </dl>
            <p>
              Standard price stated after the founding campaign: {accProduct.standardPrice}. Final
              campaign and checkout terms are being confirmed.
            </p>
            <ul>
              {accProduct.includes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p>No physical book, shipping, sharing or redistribution is included.</p>
            <p id="checkout-availability">
              {checkoutAvailable
                ? 'TEST payments only. Protected reading access is not connected yet.'
                : 'Payment and protected delivery are being connected. No payment can be made here yet.'}
            </p>
            <a className="text-link" href={accProduct.supportHref}>
              Get Purchase Support <span aria-hidden="true">↗</span>
            </a>
          </aside>
          <div className={styles.details}>
            {!hasPaymentReturn && (
              <>
                <h2>Buyer details</h2>
                <p>
                  Use example details only. Reviewing keeps them on this page. Continuing to
                  Paystack TEST submits them to the TEST order server and Paystack.
                </p>
                <form
                  className={styles.form}
                  onSubmit={reviewDetails}
                  onChange={clearReview}
                  noValidate
                >
                  {errors.length > 0 && (
                    <div
                      ref={errorSummary}
                      role="alert"
                      tabIndex={-1}
                      className={styles.errors}
                      aria-labelledby="buyer-errors-title"
                    >
                      <strong id="buyer-errors-title">Check your details</strong>
                      <ul>
                        {errors.map((error) => (
                          <li key={error.field}>
                            <a
                              href={'#buyer-' + error.field}
                              onClick={(event) => {
                                event.preventDefault()
                                document.getElementById('buyer-' + error.field)?.focus()
                              }}
                            >
                              {error.message}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className={styles.field}>
                    <label htmlFor="buyer-name">Full name</label>
                    <input
                      id="buyer-name"
                      name="name"
                      autoComplete="off"
                      required
                      maxLength={120}
                      aria-invalid={Boolean(errorFor('name')) || undefined}
                      aria-describedby={errorFor('name') ? 'buyer-name-error' : undefined}
                    />
                    {errorFor('name') && (
                      <p className={styles.fieldError} id="buyer-name-error">
                        {errorFor('name')}
                      </p>
                    )}
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="buyer-email">Email address</label>
                    <input
                      id="buyer-email"
                      name="email"
                      type="email"
                      autoComplete="off"
                      required
                      maxLength={254}
                      aria-invalid={Boolean(errorFor('email')) || undefined}
                      aria-describedby={errorFor('email') ? 'buyer-email-error' : undefined}
                    />
                    {errorFor('email') && (
                      <p className={styles.fieldError} id="buyer-email-error">
                        {errorFor('email')}
                      </p>
                    )}
                  </div>
                  <button className="button button-green" type="submit">
                    Review details
                  </button>
                </form>
                {buyer && (
                  <div className={styles.review} role="status">
                    <h3>Details ready to review</h3>
                    <p>
                      <strong>{buyer.name}</strong>
                      <br />
                      {buyer.email}
                    </p>
                    <p>
                      No order or payment has been created by this review. You can edit your details
                      above before continuing to TEST checkout.
                    </p>
                  </div>
                )}
              </>
            )}
            <PaystackCheckout buyer={buyer} onAvailabilityChange={setCheckoutAvailable} />
            <section className={styles.access} aria-labelledby="access-title">
              <h2 id="access-title">What happens after payment?</h2>
              <p>
                The intended purchase journey is verified payment followed by protected reading
                access. Access instructions will be provided once payment and fulfilment are
                complete. This journey is not operational yet.
              </p>
              <p>
                Final <a href="/licence">licence information</a> and{' '}
                <a href="/terms">purchase terms</a> are being prepared.
              </p>
            </section>
            <a className="text-link" href={accProduct.href}>
              Back to the ACC guide <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>
    </PageFrame>
  )
}
