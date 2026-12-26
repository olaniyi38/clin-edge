import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
export function ESESAPage() {
  return (
    <PageFrame
      eyebrow="ESESA™ · In development and validation"
      title="A developmental self-assessment in expert review."
      intro="ESESA™ is being developed to support reflection and professional development. It is not yet presented as a validated assessment instrument."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <div className="status-banner">
          <strong>In development and validation</strong>
          <p>
            Expert review and validation are in progress. Its six intended dimensions, question set,
            item bank, scoring profile and validation findings are not available for publication.
          </p>
        </div>
        <h2>Prospective development flow</h2>
        <div className="pathway">
          <span>Self-assessment</span>
          <i>→</i>
          <span>Feedback</span>
          <i>→</i>
          <span>Development priorities</span>
        </div>
        <p className="content-note">
          This is a proposed learning flow, not a guarantee of outcomes. ESESA™ is not for
          employment selection, certification, licensing or organisational performance decisions.
        </p>
        <a className="button button-green" href="/contact?interest=esesa">
          Discuss expert review
        </a>
      </section>
    </PageFrame>
  )
}
