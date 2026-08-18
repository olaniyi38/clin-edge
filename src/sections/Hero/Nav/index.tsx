import logo from '../../../assets/logo.png'
import { Button } from '../../../components/Button'
import styles from './style.module.css'

const navLinks = [
  { label: 'Who We Are', href: '#who-we-are' },
  { label: 'What We Do', href: '#what-we-do' },
  { label: 'Testimonials', href: '#testimonials' },
]

export function Nav() {
  const handleConsultationClick = () => {
    document.getElementById('consultation')?.scrollIntoView({ behavior: 'smooth' })
    window.history.pushState(null, '', '#consultation')
  }

  return (
    <header className={styles.NavShell}>
      <a className={styles.BrandLink} href="/" aria-label="ClinEdge Pharma Solutions home">
        <span className={styles.LogoFrame}>
          <img src={logo} alt="" className={styles.LogoImage} />
        </span>
      </a>

      <nav className={styles.Navigation} aria-label="Primary navigation">
        {navLinks.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label}
          </a>
        ))}
      </nav>

      <Button type="button" onClick={handleConsultationClick}>
        Get Free Consultation
      </Button>
    </header>
  )
}
