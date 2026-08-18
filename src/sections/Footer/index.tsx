import { Mail, Phone } from 'lucide-react'
import logo from '../../assets/logo.png'
import styles from './style.module.css'

const companyLinks = [
  { label: 'Home', href: '#' },
  { label: 'Who We Are', href: '#who-we-are' },
  { label: 'What We Do', href: '#what-we-do' },
  { label: 'Testimonials', href: '#testimonials' },
  { label: 'Consultation', href: '#consultation' },
]

export function Footer() {
  return (
    <footer className={styles.Footer}>
      <div className={styles.Inner}>
        <div className={styles.BrandColumn}>
          <div className={styles.LogoFrame}>
            <img src={logo} alt="ClinEdge Pharma Solutions" />
          </div>
          <p>
            ClinEdge Pharma Solutions empowers small and medium pharmaceutical companies with
            strategic sales, marketing, product development, workforce, brand, and regulatory
            solutions that close capability gaps and drive sustainable growth.
          </p>
        </div>

        <div className={styles.LinkColumn}>
          <h2>Company</h2>
          <nav aria-label="Footer navigation">
            {companyLinks.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <div className={styles.ContactColumn}>
          <h2>Contact Us</h2>
          <address>
            <a href="tel:+2340000000000">
              <Phone size={20} strokeWidth={2} />
              <span>+234 000 000 0000</span>
            </a>
            <a href="mailto:hello@clinedgepharma.com">
              <Mail size={20} strokeWidth={2} />
              <span>hello@clinedgepharma.com</span>
            </a>
          </address>
        </div>
      </div>
    </footer>
  )
}
