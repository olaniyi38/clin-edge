import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
import { CapabilityList } from '../../components/CapabilityList'
import { DevelopmentSteps } from '../../components/DevelopmentSteps'
import { engagementSteps } from '../../content/developmentMethod'
export function CapabilityPage() {
  return (
    <PageFrame
      eyebrow="Capability solutions"
      title="Practical capability for pharmaceutical work."
      intro="The Edge Academy develops learning resources and capability frameworks to support pharmaceutical professionals and organisations. Explore the current portfolio and its stated development status."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <CapabilityList />
        <div className="prose-grid">
          <div>
            <h2>Start with the capability need</h2>
            <ul>
              <li>Role clarity and development for pharmaceutical sales representatives.</li>
              <li>Professional reflection and development planning.</li>
              <li>Preparation and judgment in clinical conversations.</li>
              <li>Shared language for managers and coaches supporting capability.</li>
            </ul>
          </div>
          <div>
            <h2>Choose a relevant pathway</h2>
            <p>
              Use the completed ACC guide for individual professional development. ESESA™ and the
              PSR Capability System are developmental assets under review; their approved dimensions
              and validation evidence are not yet published.
            </p>
            <p>
              Possible organisational use should be scoped to the asset, evidence status and
              intended audience. No assessment, certification, hiring or performance decision is
              offered here.
            </p>
          </div>
        </div>
        <section aria-labelledby="capability-method-title">
          <h2 id="capability-method-title">How capability work develops</h2>
          <p>
            Define → Develop → Audit → Review → Validate → Improve. The method connects the
            capability question to development, examination and revision. The outputs below describe
            the purpose of each stage, not milestones already achieved by every asset.
          </p>
          <DevelopmentSteps detailed />
          <a className="text-link" href="/evidence#evidence-approach">
            Explore the evidence approach <span aria-hidden="true">↗</span>
          </a>
        </section>
        <section aria-labelledby="engagement-title">
          <h2 id="engagement-title">From a question to an agreed engagement</h2>
          <p>
            This prospective engagement sequence describes how organisational work could be scoped.
            It is separate from the development method above. Activities, responsibilities and
            evaluation criteria would need agreement before any work begins.
          </p>
          <ol className={styles.engagement} aria-label="Prospective engagement sequence">
            {engagementSteps.map((step) => (
              <li key={step.name}>
                <h3>{step.name}</h3>
                <p>{step.description}</p>
              </li>
            ))}
          </ol>
        </section>
        <div className="status-banner">
          <strong>Engagement boundary</strong>
          <p>
            An exploratory discussion can clarify the capability question and identify whether an
            existing asset is relevant. This site does not accept a paid engagement, collect an
            operational enquiry, promise a deliverable or provide regulatory, clinical or legal
            advice.
          </p>
        </div>
        <div className="status-banner">
          <strong>Evidence boundary</strong>
          <p>
            Development status is stated as it is. No learning asset is represented as validated or
            as guaranteeing professional or commercial outcomes.
          </p>
        </div>
        <a className="button button-green" href="/contact?interest=organisation">
          Discuss Your Capability Needs
        </a>
      </section>
    </PageFrame>
  )
}
