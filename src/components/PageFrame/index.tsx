import type { ReactNode } from 'react'
import { PageLayout } from '../PageLayout'
import styles from './style.module.css'
export function PageFrame({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string
  title: string
  intro: string
  children: ReactNode
}) {
  return (
    <PageLayout>
      <section className={`page-intro wrap ${styles.intro}`}>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="lead">{intro}</p>
      </section>
      {children}
    </PageLayout>
  )
}
