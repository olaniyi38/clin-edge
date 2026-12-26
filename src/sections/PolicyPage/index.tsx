import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
export function PolicyPage({ title, description }: { title: string; description: string }) {
  return (
    <PageFrame eyebrow="The Edge Academy" title={title} intro={description}>
      <section className={`content-section wrap ${styles.content}`}>
        <div className="status-banner">
          <strong>Approval pending</strong>
          <p>
            Final approved terms and operational details have not been supplied. This page does not
            create or replace a legal policy.
          </p>
        </div>
        <p>
          Do not rely on this placeholder as legal advice or as a binding policy. Approved content
          and the responsible contact channel are required before public release.
        </p>
        <a className="text-link" href="/contact">
          Contact information <span aria-hidden="true">↗</span>
        </a>
      </section>
    </PageFrame>
  )
}
