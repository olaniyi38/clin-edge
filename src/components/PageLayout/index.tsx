import type { ReactNode } from 'react'
import { Header } from '../../sections/SiteHeader'
import { Footer } from '../../sections/SiteFooter'
import styles from './style.module.css'
export function PageLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <main className={styles.main}>{children}</main>
      <Footer />
    </>
  )
}
