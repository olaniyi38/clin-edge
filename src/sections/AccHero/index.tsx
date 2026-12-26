import { accProduct } from '../../content/accProduct'
import styles from './style.module.css'

export function AccHero() {
  return (
    <section className={`acc-hero wrap ${styles.section}`}>
      <div className="acc-hero-copy">
        <p className="eyebrow">A practical guide for pharmaceutical sales representatives</p>
        <h1>{accProduct.name}</h1>
        <p>When information is everywhere, your professional value must go deeper.</p>
        <p className="acc-value">
          Move beyond product presentation. Learn to create clinically relevant conversations that
          earn attention, build professional trust and support better pharmaceutical engagement.
        </p>
        <div className="hero-actions">
          <a className="button button-green" href="#offer">Get ACC for {accProduct.price}</a>
          <a className="button button-outline" href="#inside">Preview ACC</a>
        </div>
        <p className="edition-note">
          Digital edition only. No physical or hardcover edition is currently available.
        </p>
        <div className="acc-early-offer">
          <span className="mini-cover" aria-label="Text-only ACC cover placeholder">ACC</span>
          <span className="early-offer-copy">
            <strong>Digital edition · {accProduct.price}</strong>
            <small>Purchase not open · cover artwork pending</small>
          </span>
        </div>
        <p>
          The Art of Clinical Conversations—ACC—is a practical professional-development guide
          created for pharmaceutical sales representatives who want to communicate with healthcare
          professionals more confidently, intelligently and purposefully. It helps readers move
          from simply delivering product information to conducting structured conversations grounded
          in preparation, clinical relevance, thoughtful questioning and professional judgment.
        </p>
      </div>
      <aside className="acc-product-panel">
        <div className="book-placeholder book-large">
          <span className="book-kicker">THE EDGE ACADEMY</span>
          <strong>The Art<br />of Clinical<br />Conversations</strong>
          <span className="book-subtitle">A practical guide to purposeful pharmaceutical engagement</span>
          <span className="book-bottom">DIGITAL EDITION<br />Official cover artwork pending</span>
        </div>
        <p>Preview imagery and official cover artwork have not been supplied.</p>
      </aside>
    </section>
  )
}
