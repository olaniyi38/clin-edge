import { PageLayout } from '../../components/PageLayout'
import { ArticleTemplate } from '../ArticleTemplate'
import styles from './style.module.css'
export function ArticlePage() {
  return (
    <PageLayout>
      <div className={styles.content}>
        <ArticleTemplate />
      </div>
    </PageLayout>
  )
}
