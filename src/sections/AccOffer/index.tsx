import { accProduct } from '../../content/accProduct'
import styles from './style.module.css'

export function AccOffer() {
  return (
    <section className={`offer-section ${styles.section}`} id="offer">
      <div className="wrap offer-grid">
        <div>
          <p className="eyebrow">12 · Digital edition</p>
          <h2>
            Start with a better
            <br />
            prepared conversation.
          </h2>
          <ul>
            {accProduct.includes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>
            Individual personal-use edition. Print, hardcover, sharing, resale and redistribution
            are not part of the proposed offer.
          </p>
          <p className="edition-note">
            Digital edition only. No physical or hardcover edition is currently available.
          </p>
        </div>
        <div className="offer-box">
          <span>Founding price</span>
          <strong>{accProduct.price}</strong>
          <small>
            Stated standard price after founding campaign: {accProduct.standardPrice}. Campaign
            dates require approval.
          </small>
          <a className="button button-green" href={accProduct.checkoutHref}>
            Get ACC for {accProduct.price}
          </a>
          <p className="edition-note">
            Purchases are not open yet. You can review the checkout preparation screen without
            making a payment.
          </p>
          <p>
            Payment, fulfilment, refund terms, support contacts and final licence require approval
            and operational testing before release.
          </p>
          <a className="text-link" href={accProduct.supportHref}>
            Get Purchase Support <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  )
}
