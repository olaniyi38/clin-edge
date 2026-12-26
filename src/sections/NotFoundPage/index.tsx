import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
export function NotFoundPage() {
  return (
    <PageFrame
      eyebrow="404 · Page not found"
      title="This page is not here."
      intro="The address may have changed, or the page may still be in preparation."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <a className="button button-green" href="/">
          Return home
        </a>
        <a className="text-link" href="/contact">
          Contact The Edge Academy
        </a>
        <a className="text-link" href="/intellectual-assets/art-of-clinical-conversations">
          Explore ACC
        </a>
      </section>
    </PageFrame>
  )
}
