import { accProduct } from '../../content/accProduct'
import styles from './style.module.css'

export function AccFeature() {
  return (
    <section className={`acc-feature ${styles.section}`}>
      <div className="wrap acc-feature-grid">
        <div className="acc-visual">
          <div className="book-placeholder">
            <span className="book-kicker">A PROFESSIONAL DEVELOPMENT GUIDE</span>
            <strong>
              The Art
              <br />
              of Clinical
              <br />
              Conversations
            </strong>
            <span className="book-bottom">
              THE EDGE ACADEMY
              <br />
              Digital edition · cover artwork pending
            </span>
          </div>
          <div className="edition-stamp">
            DIGITAL
            <br />
            EDITION
          </div>
        </div>
        <div className="acc-copy">
          <p className="eyebrow">Individual capability · ACC</p>
          <h2>Move beyond product presentation.</h2>
          <p>
            Learn to create clinically relevant conversations that earn attention, build
            professional trust and support better pharmaceutical engagement.
          </p>
          <p>
            The Art of Clinical Conversations is a practical professional-development guide for
            pharmaceutical sales representatives who want to communicate with healthcare
            professionals more confidently, intelligently and purposefully.
          </p>
          <a className="button button-light" href={accProduct.href}>
            Explore the ACC guide
          </a>
          <p className="price-line">
            Founding price stated: <strong>{accProduct.price}</strong>
            <span>Digital edition only · purchase not enabled</span>
          </p>
        </div>
      </div>
    </section>
  )
}
