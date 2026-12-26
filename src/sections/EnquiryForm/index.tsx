import { useRef, useState, type FormEvent } from 'react'
import { enquiryTypes, enquiryTimings } from '../../content/contact'
import styles from './style.module.css'
import { createEmailDraft } from './emailDraft'

const textFields = [
  { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 120 },
  { name: 'role', label: 'Role', type: 'text', required: true, maxLength: 120 },
  {
    name: 'organisation',
    label: 'Organisation (optional)',
    type: 'text',
    required: false,
    maxLength: 160,
  },
  { name: 'email', label: 'Email', type: 'email', required: true, maxLength: 254 },
  { name: 'phone', label: 'Phone (optional)', type: 'tel', required: false, maxLength: 40 },
]

type FieldError = { field: string; message: string }

export function EnquiryForm({ initialInterest = '' }: { initialInterest?: string }) {
  const validInitialInterest = enquiryTypes.some(([value]) => value === initialInterest)
    ? initialInterest
    : ''
  const [interest, setInterest] = useState(validInitialInterest)
  const [draft, setDraft] = useState<ReturnType<typeof createEmailDraft> | null>(null)
  const [copyMessage, setCopyMessage] = useState('')
  const draftRef = useRef<HTMLTextAreaElement>(null)
  const [errors, setErrors] = useState<FieldError[]>([])
  const summaryRef = useRef<HTMLDivElement>(null)
  const errorFor = (field: string) => errors.find((error) => error.field === field)?.message

  const validate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (field: string) => String(form.get(field) ?? '').trim()
    const nextErrors: FieldError[] = []
    if (!value('name')) nextErrors.push({ field: 'name', message: 'Enter your name.' })
    if (!value('role')) nextErrors.push({ field: 'role', message: 'Enter your role.' })
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email')))
      nextErrors.push({ field: 'email', message: 'Enter a valid email address.' })
    const phone = value('phone')
    const phoneDigits = phone.replace(/\D/g, '')
    if (
      phone &&
      (!/^\+?[\d\s().-]+$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15)
    )
      nextErrors.push({
        field: 'phone',
        message: 'Enter a phone number with 7 to 15 digits, or leave it blank.',
      })
    if (!enquiryTypes.some(([option]) => option === value('interest')))
      nextErrors.push({ field: 'type', message: 'Choose an enquiry type to continue.' })
    if (!value('need'))
      nextErrors.push({ field: 'need', message: 'Tell us what you need help with.' })
    if (!enquiryTimings.some(([option]) => option === value('timing')))
      nextErrors.push({
        field: 'timing',
        message: 'Choose your preferred timing, including no date yet if you are exploring.',
      })
    if (form.get('consent') !== 'on')
      nextErrors.push({
        field: 'consent',
        message: 'Confirm that you will review and send the email draft.',
      })
    setErrors(nextErrors)
    if (nextErrors.length) {
      setDraft(null)
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    const emailDraft = createEmailDraft(form)
    setDraft(emailDraft)
    setCopyMessage('')
    // Hand off to the visitor's mail client; this cannot confirm sending or receipt.
    try {
      window.open(emailDraft.url, '_self')
    } catch {
      /* The visible draft remains available. */
    }
  }

  const clearFeedback = () => {
    setErrors([])
    setDraft(null)
    setCopyMessage('')
  }

  const copyDraft = async () => {
    if (!draft) return
    try {
      await navigator.clipboard.writeText(draft.text)
      setCopyMessage('Draft copied. Paste it into a new email and send it to the address shown.')
    } catch {
      draftRef.current?.focus()
      draftRef.current?.select()
      setCopyMessage('Copy was unavailable. The draft is selected so you can copy it manually.')
    }
  }

  return (
    <div className={'form-shell ' + styles.form}>
      <div className="status-banner">
        <strong>Prepare an email enquiry</strong>
        <p>
          The button opens your email app with a prepared draft. Review it and press Send there. The
          website does not send or save your enquiry.
        </p>
      </div>
      <form onSubmit={validate} onChange={clearFeedback} noValidate>
        {errors.length > 0 && (
          <div
            ref={summaryRef}
            id="enquiry-errors"
            className={styles.errorSummary}
            role="alert"
            tabIndex={-1}
            aria-labelledby="enquiry-error-title"
          >
            <strong id="enquiry-error-title">Check your responses</strong>
            <ul>
              {errors.map((error) => (
                <li key={error.field}>
                  <a
                    href={'#enquiry-' + error.field}
                    onClick={(event) => {
                      event.preventDefault()
                      document.getElementById('enquiry-' + error.field)?.focus()
                    }}
                  >
                    {error.message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {textFields.map((field) => (
          <div className={styles.field} key={field.name}>
            <label htmlFor={'enquiry-' + field.name}>{field.label}</label>
            <input
              id={'enquiry-' + field.name}
              name={field.name}
              type={field.type}
              required={field.required}
              maxLength={field.maxLength}
              autoComplete="off"
              aria-invalid={Boolean(errorFor(field.name)) || undefined}
              aria-describedby={
                errorFor(field.name) ? 'enquiry-' + field.name + '-error' : undefined
              }
            />
            {errorFor(field.name) && (
              <p id={'enquiry-' + field.name + '-error'} className={styles.fieldError}>
                {errorFor(field.name)}
              </p>
            )}
          </div>
        ))}
        <div className={styles.field}>
          <label htmlFor="enquiry-type">Interest category</label>
          <select
            id="enquiry-type"
            name="interest"
            value={interest}
            required
            aria-invalid={Boolean(errorFor('type')) || undefined}
            aria-describedby={errorFor('type') ? 'enquiry-type-error' : undefined}
            onChange={(event) => setInterest(event.target.value)}
          >
            <option value="">Select an enquiry</option>
            {enquiryTypes.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
          {errorFor('type') && (
            <p id="enquiry-type-error" className={styles.fieldError}>
              {errorFor('type')}
            </p>
          )}
        </div>
        <div className={styles.field}>
          <label htmlFor="enquiry-need">What do you need help with?</label>
          <textarea
            id="enquiry-need"
            name="need"
            required
            maxLength={3000}
            aria-invalid={Boolean(errorFor('need')) || undefined}
            aria-describedby={errorFor('need') ? 'enquiry-need-error' : undefined}
          />
          {errorFor('need') && (
            <p id="enquiry-need-error" className={styles.fieldError}>
              {errorFor('need')}
            </p>
          )}
        </div>
        <div className={styles.field}>
          <label htmlFor="enquiry-timing">Preferred timing</label>
          <select
            id="enquiry-timing"
            name="timing"
            required
            aria-invalid={Boolean(errorFor('timing')) || undefined}
            aria-describedby={errorFor('timing') ? 'enquiry-timing-error' : undefined}
          >
            <option value="">Select a timeframe</option>
            {enquiryTimings.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
          {errorFor('timing') && (
            <p id="enquiry-timing-error" className={styles.fieldError}>
              {errorFor('timing')}
            </p>
          )}
        </div>
        <div>
          <label className={styles.consent} htmlFor="enquiry-consent">
            <input
              id="enquiry-consent"
              name="consent"
              type="checkbox"
              required
              aria-invalid={Boolean(errorFor('consent')) || undefined}
              aria-describedby={errorFor('consent') ? 'enquiry-consent-error' : undefined}
            />{' '}
            I understand I need to review and send this enquiry in my email app.
          </label>
          {errorFor('consent') && (
            <p id="enquiry-consent-error" className={styles.fieldError}>
              {errorFor('consent')}
            </p>
          )}
        </div>
        <button className="button button-green" type="submit">
          Open email draft
        </button>
        {draft && (
          <div className={styles.draft}>
            <p role="status">
              Your email draft is ready. Review and send it in your email app. If it did not open,
              use the link or copy the draft below. Nothing has been sent by this website.
            </p>
            <a className="text-link" href={draft.url}>
              Open the prepared email again
            </a>
            <label htmlFor="enquiry-draft">Email draft</label>
            <textarea ref={draftRef} id="enquiry-draft" readOnly value={draft.text} />
            <button className="button button-outline" type="button" onClick={copyDraft}>
              Copy email draft
            </button>
            {copyMessage && <p role="status">{copyMessage}</p>}
          </div>
        )}
        <p className="form-footnote">
          Entered values remain transient in this page only and are not sent, stored, or connected
          to a contact list.
        </p>
      </form>
    </div>
  )
}
