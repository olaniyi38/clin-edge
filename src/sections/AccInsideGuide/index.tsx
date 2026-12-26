import { accProduct } from '../../content/accProduct'
import styles from './style.module.css'

export function AccInsideGuide() {
  return (
    <section className={`acc-section section-cream ${styles.section}`} id="inside">
      <div className="wrap">
        <p className="eyebrow">05 · What is inside</p>
        <h2>Guidance designed for reflection and practice.</h2>
        <div className="inside-grid">
          <div>
            <strong>Practical guidance</strong>
            <p>Structured conversation principles, worked examples and preparation support.</p>
          </div>
          <div>
            <strong>Learning activities</strong>
            <p>Planning prompts, practice activities and end-of-section summaries.</p>
          </div>
        </div>
        <div className="preview-notice">
          <strong>Protected preview not available yet.</strong>
          <span>An approved sample excerpt and public preview permissions have not been supplied.</span>
        </div>
        <div className="hero-actions">
          <a className="button button-green" href="#offer">Get ACC for {accProduct.price}</a>
        </div>
      </div>
    </section>
  )
}
