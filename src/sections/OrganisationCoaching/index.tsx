import styles from './style.module.css'


export function OrganisationCoaching() {
  return <section className={`organisation-section wrap ${styles.section}`}><div className="organisation-copy"><p className="eyebrow">For organisations</p><h2>Build shared language<br/>for better conversations.</h2><p>ACC can support a common coaching language before and after learning—not replace field leadership, contextual coaching or thoughtful evaluation.</p><a className="text-link" href="/contact?interest=team">Discuss Team Access <span aria-hidden="true">↗</span></a></div><div className="organisation-diagram"><div className="diagram-side"><span>Before</span><strong>Prepare</strong><small>Reflect on the conversation</small></div><div className="diagram-bridge" aria-hidden="true"><span>↔</span><i/></div><div className="diagram-side"><span>After</span><strong>Coach</strong><small>Discuss practice and learning</small></div><p>Illustrative learning flow · not a performance measure</p></div></section>
}
