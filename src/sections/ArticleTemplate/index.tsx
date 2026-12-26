import styles from './style.module.css'

export function ArticleTemplate() {
  return <article className={`content-section wrap ${styles.article}`}>
    <p className="eyebrow">Research and Insights · Article status</p>
    <h1>Article not available</h1>
    <p className="lead">No approved article is published at this address. We do not fill this page with illustrative research or unsourced claims.</p>
    <dl className={styles.metadata}>
      <div><dt>Publication date</dt><dd>Pending an approved publication</dd></div>
      <div><dt>Sources and method</dt><dd>Will be stated with each approved article</dd></div>
      <div><dt>Limitations</dt><dd>Will be stated with each approved article</dd></div>
    </dl>
    <a className="text-link" href="/research-insights">Return to Research and Insights</a>
  </article>
}
