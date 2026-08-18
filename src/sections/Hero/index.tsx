import char1 from '../../assets/char1.jpg'
import chart3 from '../../assets/chart3.jpg'
import team from '../../assets/team.jpg'
import { Button } from '../../components/Button'
import { Nav } from './Nav'
import styles from './style.module.css'

export function Hero() {
  const handleConsultationClick = () => {
    document.getElementById('consultation')?.scrollIntoView({ behavior: 'smooth' })
    window.history.pushState(null, '', '#consultation')
  }

  return (
    <main className={styles.HeroSection}>
      <Nav />

      <section className={styles.HeroContent} aria-labelledby="hero-heading">
        <div className={styles.CopyColumn}>
          <p className={styles.Eyebrow}>Innovation Empowering Impact</p>
          <h1 id="hero-heading" className={styles.Title}>
            Empowering <span>Pharma Growth</span> With Strategic Consulting
          </h1>
          <p className={styles.Subtitle}>
            We help small and medium pharmaceutical companies close capability gaps,
            strengthen market strategy, and transform products and brands into sustainable
            engines of growth.
          </p>

          <div className={styles.Actions}>
            <Button type="button" onClick={handleConsultationClick}>
              Get Free Consultation
            </Button>
          </div>
        </div>

        <div className={styles.VisualColumn} aria-label="Pharmaceutical business team and analytics showcase">
          <div className={styles.MasonryGrid}>
            <div className={styles.GridColumn}>
              <div className={`${styles.ImageCard} ${styles.CardTopLeft}`}>
                <img src={char1} alt="Pharmaceutical business analytics chart" />
              </div>
              <div className={`${styles.ImageCard} ${styles.CardMidLeft}`}>
                <img src={team} alt="Pharmaceutical consulting team" />
              </div>
            </div>
            <div className={styles.GridColumn}>
              <div className={`${styles.ImageCard} ${styles.CardRight}`}>
                <img src={chart3} alt="Pharmaceutical market strategy performance" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
