import { enquiryEmail } from '../../content/contact'
import styles from './style.module.css'

const footerGroups = [
  { title: 'Organisation', links: [{ label: 'About', href: '/about' }] },
  {
    title: 'Capability',
    links: [
      { label: 'Capability solutions', href: '/capability-solutions' },
      { label: 'PSR Capability System', href: '/capability-solutions/psr-capability-system' },
      { label: 'Intellectual assets', href: '/intellectual-assets' },
      { label: 'Explore ACC', href: '/intellectual-assets/art-of-clinical-conversations' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Research and Insights', href: '/research-insights' },
      { label: 'Evidence', href: '/evidence' },
    ],
  },
]
const legalLinks = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Accessibility', href: '/accessibility' },
  { label: 'ACC licence', href: '/licence' },
]

export function Footer() {
  return (
    <footer className={'site-footer ' + styles.shell}>
      <div className={'wrap ' + styles.main}>
        <div className={styles.brand}>
          <a className="wordmark footer-mark" href="/">
            <span>
              THE EDGE ACADEMY<small>EVOLVE BEYOND</small>
            </span>
          </a>
          <p>Building the people and systems behind pharmaceutical commercial excellence.</p>
        </div>
        <nav className={styles.navigation} aria-label="Footer navigation">
          <div className={styles.desktopGroups}>
            {footerGroups.map((group) => (
              <section className={styles.group} key={group.title}>
                <h2>{group.title}</h2>
                {group.links.map((link) => (
                  <a href={link.href} key={link.href}>
                    {link.label}
                  </a>
                ))}
              </section>
            ))}
          </div>
          <div className={styles.mobileGroups}>
            {footerGroups.map((group) => (
              <details className={styles.accordion} key={group.title}>
                <summary>{group.title}</summary>
                <div className={styles.group}>
                  {group.links.map((link) => (
                    <a href={link.href} key={link.href}>
                      {link.label}
                    </a>
                  ))}
                </div>
              </details>
            ))}
          </div>
          <section className={styles.group} aria-labelledby="footer-contact-title">
            <h2 id="footer-contact-title">Contact</h2>
            <a href="/contact">Enquiry options</a>
            <a className={styles.email} href={'mailto:' + enquiryEmail}>
              {enquiryEmail}
            </a>
          </section>
        </nav>
      </div>
      <div className={'wrap ' + styles.bottom}>
        <nav className={styles.legal} aria-label="Legal information">
          {legalLinks.map((link) => (
            <a href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className={styles.status}>
          <span>© {new Date().getFullYear()} The Edge Academy</span>
          <span>Release status: preparation · not open for public transactions</span>
        </div>
      </div>
    </footer>
  )
}
