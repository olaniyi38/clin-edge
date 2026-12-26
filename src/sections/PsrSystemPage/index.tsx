import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
export function PsrSystemPage() {
  return (
    <PageFrame
      eyebrow="PSR Capability System · In development and validation"
      title="Building an architecture for professional capability."
      intro="The PSR Capability System is in development and validation. Its purpose is to support pharmaceutical sales representative capability development—not to claim an established standard."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <div className="status-banner">
          <strong>In development and validation</strong>
          <p>
            Approved domain names, detailed architecture, item bank and a dated development timeline
            are not yet available for public release.
          </p>
        </div>
        <h2>Role clarity and development</h2>
        <p>
          The intended focus is capability development for the pharmaceutical sales representative
          role, with relevance to representatives, managers and coaches. The system is not an
          employment-selection or hiring tool.
        </p>
        <h2>Potential use</h2>
        <p>
          Its intended application is to support role understanding, development conversations and
          learning priorities. The exact development sequence and framework content remain under
          review; domain names and sequence steps will be published only when approved.
        </p>
        <p>
          The system is not currently presented as a national standard, certification, validated
          instrument or guarantee of organisational performance.
        </p>
        <a className="button button-green" href="/contact?interest=organisation">
          Discuss organisational application
        </a>
      </section>
    </PageFrame>
  )
}
