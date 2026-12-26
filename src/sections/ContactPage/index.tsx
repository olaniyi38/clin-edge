import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
import { EnquiryForm } from '../EnquiryForm'
import { enquiryEmail } from '../../content/contact'
export function ContactPage() {
  const initialInterest = new URLSearchParams(location.search).get('interest') ?? ''
  return (
    <PageFrame
      eyebrow="Contact"
      title="Start with the question you need answered."
      intro="Tell us about organisational capability, ACC, research or collaboration. Complete the form to prepare an email, then review and send it in your email app."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <div className={styles.emailContact}>
          <h2>Email your enquiry</h2>
          <a className="text-link" href={'mailto:' + enquiryEmail}>
            {enquiryEmail}
          </a>
          <p>Email us directly, or use the form below to prepare your message.</p>
        </div>
        <EnquiryForm initialInterest={initialInterest} />
      </section>
    </PageFrame>
  )
}
