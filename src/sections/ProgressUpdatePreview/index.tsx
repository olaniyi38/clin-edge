import { useState, type FormEvent } from 'react'
import styles from './style.module.css'

const topics = ['ESESA™ development', 'PSR Capability System progress', 'Research and Insights', 'ACC release readiness']

export function ProgressUpdatePreview() {
  const [topic, setTopic] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  const validate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!topic) {
      setMessage('Choose a topic to check this local preview.')
      setError(true)
      return
    }
    setMessage('Preference preview checked. You are not subscribed and no contact information was collected.')
    setError(false)
  }

  return <section className={styles.section} aria-labelledby="progress-update-title">
    <div>
      <p className="eyebrow">Progress updates</p>
      <h2 id="progress-update-title">Choose what you would like to follow.</h2>
      <p>This is an interaction preview only. No newsletter, mailing list or external analytics service is connected.</p>
    </div>
    <form onSubmit={validate} noValidate>
      <label htmlFor="progress-topic">Topic</label>
      <select id="progress-topic" value={topic} onChange={event => { setTopic(event.target.value); setMessage('') }}>
        <option value="">Select a topic</option>
        {topics.map(item => <option value={item} key={item}>{item}</option>)}
      </select>
      <button className="button button-green" type="submit">Preview update preference</button>
      {message && <p className={error ? styles.error : styles.success} role={error ? 'alert' : 'status'}>{message}</p>}
    </form>
  </section>
}
