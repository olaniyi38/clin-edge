import { Check, UsersRound } from 'lucide-react'
import styles from './style.module.css'

const testimonialCopy =
  'I have no doubt that the same expertise, and passion for excellence will make ClinEdge Pharma Solutions a trusted partner for organisations seeking sustainable growth and impactful pharmaceutical marketing solutions.'

const aboutHighlights = [
  'Empowering small and medium pharmaceutical companies.',
  'Bridging sales, marketing, workforce, and product development gaps.',
  'Building stronger structures for sustainable industry growth.',
]

export function About() {
  return (
    <section className={styles.AboutSection} id="who-we-are" aria-labelledby="who-we-are-heading">
      <div className={styles.Inner}>
        <aside className={styles.FounderCard} aria-label="Founder introduction and testimonial">
          <div className={styles.PortraitPlaceholder} aria-hidden="true">
            <span />
          </div>
          <div className={styles.FounderMeta}>
            <h3>Alao Bamidele “Dele”</h3>
            <div className={styles.Rule} />
            <p>Founder, ClinEdge Pharma Solutions</p>
          </div>

          <figure className={styles.QuoteBlock}>
            <blockquote>{testimonialCopy}</blockquote>
            <figcaption>
              <strong>Dr. Lolu Ojo</strong>
              <span>Managing Director/CEO, Merit Healthcare Limited</span>
            </figcaption>
          </figure>
        </aside>

        <div className={styles.CopyColumn}>
          <p className={styles.Eyebrow}>
            <span className={styles.EyebrowIcon}>W</span>
            Who We Are
          </p>
          <h2 id="who-we-are-heading" className={styles.Title}>
            The Growth Partner For Emerging Pharmaceutical Companies
          </h2>
          <p className={styles.Description}>
            We empower small and medium pharmaceutical companies with strategic sales,
            marketing, workforce, product development, brand, and regulatory solutions.
            Our work closes capability gaps, strengthens weak structures, and helps promising
            firms become competitive players in a stronger pharmaceutical ecosystem.
          </p>

          <div className={styles.ProofGrid}>
            <ul className={styles.HighlightList}>
              {aboutHighlights.map((highlight) => (
                <li key={highlight}>
                  <Check size={17} strokeWidth={2.4} />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>

            <div className={styles.ExperienceCard}>
              <div className={styles.IconStack}>
                <span />
                <span />
                <span />
              </div>
              <div>
                <strong>
                  <UsersRound size={22} strokeWidth={2.2} />
                  Trusted Expertise
                </strong>
                <p>Strategic marketing insight, product understanding, and people-building experience.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
