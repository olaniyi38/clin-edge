import styles from './style.module.css'


export function AccProfessionalReview() {
  return <section className={`review-section ${styles.section}`}><div className="wrap review-inner"><p className="eyebrow">10 · Professional review</p><blockquote>“A professional review statement has not been supplied for publication.”</blockquote><p>Permission to identify a reviewer is not a substitute for the exact approved quotation and its publication consent. No endorsement is implied.</p><a href="/evidence#reviews" className="text-link">See review status <span aria-hidden="true">↗</span></a></div></section>
}
