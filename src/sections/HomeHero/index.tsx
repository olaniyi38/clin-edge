import { accProduct } from '../../content/accProduct'
import styles from './style.module.css'

export function HomeHero() {
  return (
    <section className={`hero wrap ${styles.section}`}>
      <div className="hero-copy">
        <p className="eyebrow">
          <span className="eyebrow-rule" />
          Pharmaceutical capability. Built with evidence.
        </p>
        <h1>Advancing the people and systems behind pharmaceutical commercial excellence.</h1>
        <p className="hero-lede">
          The Edge Academy develops practical capability for pharmaceutical professionals and
          organisations—grounded in the realities of the field and a commitment to better evidence.
        </p>
        <div className="hero-actions">
          <a className="button button-green" href={accProduct.href}>
            Explore the ACC digital edition
          </a>
          <a className="text-link" href="/capability-solutions">
            Explore capability solutions <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="hero-support-links">
          <a className="evidence-link" href="#ecosystem">
            Explore Our Capability Ecosystem <span aria-hidden="true">↗</span>
          </a>
          <a className="evidence-link" href="/evidence">
            View Evidence and Professional Reviews <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
      <div
        className="hero-art"
        role="img"
        aria-label="Evidence-led capability cycle connecting knowledge, judgment, application and evidence around people and organisational practice"
      >
        <div className="art-label">CAPABILITY IN PRACTICE</div>
        <div className="orbit orbit-one" />
        <div className="orbit orbit-two" />
        <div className="art-center">
          <span className="art-center-mark">People</span>
          <span>
            Human capability
            <br />
            Organisational practice
          </span>
        </div>
        <span className="orbit-label label-one">Knowledge</span>
        <span className="orbit-label label-two">Judgment</span>
        <span className="orbit-label label-three">Application</span>
        <span className="orbit-label label-four">Evidence</span>
        <div className="art-caption">A connected system, not a single intervention.</div>
      </div>
    </section>
  )
}
