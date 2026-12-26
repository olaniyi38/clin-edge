import styles from './style.module.css'


export function ResearchPreview() {
  return <section className={`insight-preview wrap ${styles.section}`}><div className="section-heading"><div><p className="eyebrow">Research and Insights</p><h2>Work in progress,<br/>shared with care.</h2></div><p>We will publish dated, sourced insights as they are approved. There are no approved public articles available yet.</p></div><div className="empty-state"><span className="empty-mark" aria-hidden="true">•</span><div><strong>Research library in preparation</strong><p>Approved publications will appear here with their sources, methods and limitations.</p></div><a className="text-link" href="/research-insights">Visit the library <span aria-hidden="true">↗</span></a></div></section>
}
