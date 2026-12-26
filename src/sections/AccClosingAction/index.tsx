import styles from './style.module.css'

export function AccClosingAction() {
  return (
    <section className={`acc-final ${styles.section}`}>
      <div className="wrap acc-final-inner">
        <div>
          <p className="eyebrow">14 · Continue with purpose</p>
          <h2>
            Turn product conversations
            <br />
            into professional exchanges.
          </h2>
          <p>Review the digital edition offer or ask a purchase question.</p>
        </div>
        <div className="hero-actions">
          <a className="button button-light" href="#offer">
            Get ACC for ₦7,500
          </a>
          <a className="text-link light-link" href="/contact?interest=acc-support">
            Get Purchase Support <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  )
}
