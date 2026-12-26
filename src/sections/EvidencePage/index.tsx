import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
import { DevelopmentSteps } from '../../components/DevelopmentSteps'
import { evidenceDefinitions } from '../../content/evidenceDefinitions'
export function EvidencePage() {
  return (
    <PageFrame
      eyebrow="Evidence"
      title="Readiness is not the same as validation."
      intro="A public register of what exists, what is under review, and what still needs evidence. We do not present development status as proof of effectiveness."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <section id="evidence-approach" aria-labelledby="evidence-approach-title">
          <h2 id="evidence-approach-title">From development to supporting evidence</h2>
          <p>
            Our method is Define → Develop → Audit → Review → Validate → Improve. It describes how
            work should be examined and improved, not proof that an asset has completed every stage.
            Creating a resource, auditing it and obtaining a professional review do not establish
            validation or commercial effectiveness.
          </p>
          <DevelopmentSteps detailed />
        </section>
        <h2>Current asset status</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Asset</th>
                <th>Current status</th>
                <th>Evidence boundary</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>ACC</th>
                <td>Completed professional-development asset</td>
                <td>No independent effectiveness, sales or prescription outcome claim.</td>
              </tr>
              <tr>
                <th>ESESA™</th>
                <td>In development and validation</td>
                <td>Not a psychometric instrument, hiring tool or certified assessment.</td>
              </tr>
              <tr>
                <th>PSR Capability System</th>
                <td>In development and validation</td>
                <td>
                  No approved domain names, validation findings, certification or industry-standard
                  claim.
                </td>
              </tr>
              <tr>
                <th>Workbooks & pathways</th>
                <td>Advanced prototypes; pilot and calibration pending</td>
                <td>Not represented as field-tested or validated.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <section aria-labelledby="evidence-definitions-title">
          <h2 id="evidence-definitions-title">What the evidence terms mean</h2>
          <p>
            These terms describe different kinds of evidence. They are not interchangeable badges or
            a claim that every asset has reached each stage. Any asset-specific claim needs
            supporting records and approval within its actual scope.
          </p>
          <dl className={styles.definitions}>
            {evidenceDefinitions.map((definition) => (
              <div key={definition.term}>
                <dt>{definition.term}</dt>
                <dd>{definition.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div id="reviews" className="status-banner">
          <strong>Professional reviews</strong>
          <p>
            No exact publication permission has been confirmed for the supplied testimonial.
            Reviewer identification permission alone is not published as an endorsement.
          </p>
        </div>
        <p className="content-note">
          Evidence entries, review dates and methods will be added only when source records and
          publication permissions are approved.
        </p>
        <a className="text-link" href="/contact?interest=research">
          Ask about evidence and research <span aria-hidden="true">↗</span>
        </a>
      </section>
    </PageFrame>
  )
}
