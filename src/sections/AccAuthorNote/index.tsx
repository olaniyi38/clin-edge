import styles from './style.module.css'


export function AccAuthorNote() {
  return <section className={`acc-section wrap author-section ${styles.section}`}><div><p className="eyebrow">11 · About the author</p><h2>Author information</h2></div><div><p>The author’s professional background spans pharmacy, pharmaceutical sales, field leadership, capability development, coaching and consulting. The approved full biography and portrait are pending.</p><a className="text-link" href="/about">About The Edge Academy <span aria-hidden="true">↗</span></a></div></section>
}
