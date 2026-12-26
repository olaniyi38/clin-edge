import { accProduct } from '../../content/accProduct'
import styles from './style.module.css'

export function CapabilityCTA() {
  return (
    <section className={`closing-band ${styles.section}`}>
      <div className="wrap closing-inner">
        <div>
          <p className="eyebrow">The Art of Clinical Conversations</p>
          <h2>
            Start with a better
            <br />
            prepared conversation.
          </h2>
        </div>
        <div className="closing-actions">
          <a className="button button-light" href={accProduct.href}>
            Explore the ACC digital edition
          </a>
          <a className="text-link light-link" href="/contact?interest=team">
            Discuss team access <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  )
}
