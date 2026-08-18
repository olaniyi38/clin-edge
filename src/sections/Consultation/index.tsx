import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '../../components/Button'
import styles from './style.module.css'

const serviceOptions = [
  'Pharma Brand Revitalisation',
  'Workforce Strategy Consulting',
  'Strategic Skills Development',
  'Product And Brand Evolution',
  'Regulatory Advisory',
]

const companyStageOptions = [
  'Early-stage pharmaceutical company',
  'Growing SME pharmaceutical company',
  'Established brand seeking repositioning',
  'Preparing product launch or registration',
]

export function Consultation() {
  return (
    <section className={styles.ConsultationSection} id="consultation" aria-labelledby="consultation-heading">
      <div className={styles.Inner}>
        <div className={styles.Header}>
          <p className={styles.Eyebrow}>
            <span>C</span>
            Consultation
          </p>
          <h2 id="consultation-heading">Start A Focused Pharma Growth Conversation</h2>
          <p>
            Share the business challenge, capability gap, or product opportunity you want to
            explore. ClinEdge will use this context to understand where strategic consulting can
            create the most useful next step.
          </p>
        </div>

        <form className={styles.Form}>
          <div className={styles.FieldGrid}>
            <label className={styles.Field}>
              <span>Full name</span>
              <Input className={styles.Control} type="text" name="fullName" placeholder="Your name" autoComplete="name" />
            </label>

            <label className={styles.Field}>
              <span>Work email</span>
              <Input className={styles.Control} type="email" name="email" placeholder="name@company.com" autoComplete="email" />
            </label>

            <label className={styles.Field}>
              <span>Company name</span>
              <Input className={styles.Control} type="text" name="company" placeholder="Pharmaceutical company" autoComplete="organization" />
            </label>

            <label className={styles.Field}>
              <span>Your role</span>
              <Input className={styles.Control} type="text" name="role" placeholder="Founder, CEO, Product Manager..." />
            </label>

            <label className={styles.Field}>
              <span>Primary service need</span>
              <Select className={styles.Control} name="serviceNeed" defaultValue="">
                <option value="" disabled>
                  Select a service area
                </option>
                {serviceOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </label>

            <label className={styles.Field}>
              <span>Company stage</span>
              <Select className={styles.Control} name="companyStage" defaultValue="">
                <option value="" disabled>
                  Select company stage
                </option>
                {companyStageOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </label>

            <label className={styles.Field}>
              <span>Preferred timeline</span>
              <Select className={styles.Control} name="timeline" defaultValue="">
                <option value="" disabled>
                  When do you want to start?
                </option>
                <option value="Immediately">Immediately</option>
                <option value="Within 30 days">Within 30 days</option>
                <option value="This quarter">This quarter</option>
                <option value="Still exploring">Still exploring</option>
              </Select>
            </label>

            <label className={styles.Field}>
              <span>Phone number</span>
              <Input className={styles.Control} type="tel" name="phone" placeholder="Optional" autoComplete="tel" />
            </label>
          </div>

          <label className={styles.MessageField}>
            <span>What should we help you solve?</span>
            <Textarea
              className={styles.MessageControl}
              name="challenge"
              placeholder="Tell us about the brand, product, workforce, regulatory, or market growth challenge you want to discuss."
            />
          </label>

          <div className={styles.FormFooter}>
            <p>No long brief needed. A concise note is enough to begin the conversation.</p>
            <Button type="submit">Request Consultation</Button>
          </div>
        </form>
      </div>
    </section>
  )
}
