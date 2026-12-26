import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
import { useState } from 'react'
import { ProgressUpdatePreview } from '../ProgressUpdatePreview'
export function InsightsPage() {
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState('All topics')
  const categories = [
    'All topics',
    'Capability assessment',
    'Workforce',
    'Commercial strategy',
    'Treatment gaps',
    'Industry intelligence',
  ]
  const matches: string[] = []
  return (
    <PageFrame
      eyebrow="Research and Insights"
      title="Useful insight begins with traceable evidence."
      intro="Explore approved work on pharmaceutical capability, workforce, commercial strategy, treatment gaps and industry intelligence. The public library is being prepared."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <div className="search-controls">
          <label>
            Search the library
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search approved publications"
            />
          </label>
          <label>
            Filter by topic
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="result-count" aria-live="polite">
          {matches.length} approved publications
          {query || topic !== 'All topics' ? ' match the current search and topic filters' : ''}
        </p>
        <div className="empty-state large-empty">
          <span className="empty-mark" aria-hidden="true">
            •
          </span>
          <div>
            <strong>No approved publications are available yet.</strong>
            <p>
              {query || topic !== 'All topics'
                ? 'The approved publication library is currently empty, so these filters cannot return an article yet.'
                : 'Articles will include publication dates, sources, methods, limitations and related work. No draft or illustrative article is presented as research.'}
            </p>
          </div>
        </div>
      </section>
      <div className="wrap">
        <ProgressUpdatePreview />
      </div>
    </PageFrame>
  )
}
