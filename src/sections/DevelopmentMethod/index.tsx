import styles from './style.module.css'
import { DevelopmentSteps } from '../../components/DevelopmentSteps'

export function DevelopmentMethod() {
  return (
    <section className={`method-section wrap ${styles.section}`}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Our method</p>
          <h2>
            Progress with discipline.
            <br />
            Evidence at every turn.
          </h2>
        </div>
        <p>
          Our working method moves from a clear capability question through development and review.
          Validation is a necessary stage—not a claim we make ahead of the work.
        </p>
      </div>
      <DevelopmentSteps />
      <p className="method-note">
        A development framework. It does not itself establish effectiveness, regulatory compliance
        or commercial outcomes.
      </p>
    </section>
  )
}
