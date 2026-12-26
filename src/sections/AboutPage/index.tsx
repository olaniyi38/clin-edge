import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
export function AboutPage() {
  return (
    <PageFrame
      eyebrow="About The Edge Academy"
      title="Evolve beyond the limits of capability."
      intro="The Edge Academy advances pharmaceutical capability through professional learning, practical frameworks and a disciplined commitment to evidence."
    >
      <section className={`content-section wrap ${styles.content} prose-grid`}>
        <div>
          <h2>Our mission</h2>
          <p>
            To advance the people and systems behind pharmaceutical commercial excellence with
            practical, evidence-aware capability development.
          </p>
          <h2>Context</h2>
          <p>
            Pharmaceutical commercial work depends on capable people, thoughtful professional
            conversations and organisational support. The Academy develops learning resources and
            capability frameworks for these needs.
          </p>
          <h2>Principles</h2>
          <p>
            We develop tools for real work, distinguish development from validation, qualify what is
            still under review, and state clearly what evidence is and is not available.
          </p>
        </div>
        <div>
          <h2>Developmental roadmap</h2>
          <ul className="roadmap">
            <li>
              <strong>Completed learning asset</strong>
              <span>The Art of Clinical Conversations (ACC); release controls remain pending.</span>
            </li>
            <li>
              <strong>In development and validation</strong>
              <span>ESESA™ developmental self-assessment.</span>
            </li>
            <li>
              <strong>In development and validation</strong>
              <span>PSR Capability System.</span>
            </li>
            <li>
              <strong>Prototype stage</strong>
              <span>Workbooks and pathways; pilot and calibration pending.</span>
            </li>
          </ul>
          <h2>Founder</h2>
          <p>Founder biography and portrait are not yet approved for this public experience.</p>
        </div>
      </section>
    </PageFrame>
  )
}
