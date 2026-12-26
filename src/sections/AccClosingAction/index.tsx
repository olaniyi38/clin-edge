import { accProduct } from '../../content/accProduct'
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
          <p>Review the digital edition offer or explore what’s inside the guide.</p>
          <a className="text-link light-link" href={accProduct.supportHref}>
            Get Purchase Support <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="hero-actions">
          <a className="button button-light" href="#offer">
            Get ACC for {accProduct.price}
          </a>
          <a className="text-link light-link" href="#inside">Preview ACC</a>
        </div>
      </div>
    </section>
  )
}
