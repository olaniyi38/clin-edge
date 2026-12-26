import styles from './style.module.css'


export function AccLearningTools() {
  const pathway = [
    { name: 'Physician', meaning: 'Understand the healthcare professional, practice environment and likely clinical priorities.' },
    { name: 'Discovery', meaning: 'Explore the healthcare professional’s perspective through thoughtful questions and attentive listening.' },
    { name: 'Need', meaning: 'Clarify the clinical, patient-management or practice consideration that deserves attention.' },
    { name: 'Evidence', meaning: 'Introduce relevant scientific and product evidence accurately, responsibly and at the appropriate depth.' },
    { name: 'Value', meaning: 'Connect evidence to a meaningful professional or clinical consideration without exaggeration.' },
    { name: 'Next Step', meaning: 'Conclude with a relevant and mutually understood action that reflects the conversation.' },
  ]

  return <section className={`acc-section wrap ${styles.section}`}>
    <div className="section-heading"><div><p className="eyebrow">06 · Learning pathway & tools</p><h2>Resources for thoughtful practice.</h2></div><p>The pathway offers a way to think through a professional conversation; apply it with judgment rather than as an inflexible script.</p></div>
    <ol className="pathway" aria-label="ACC learning pathway">{pathway.map((step) => <li key={step.name}>{step.name}</li>)}</ol>
    <dl>{pathway.map((step) => <div key={step.name}><dt><strong>{step.name}</strong></dt><dd>{step.meaning}</dd></div>)}</dl>
    <p>Throughout the book, readers are introduced to structured tools—including T.R.A.C.™, SPIN™, C.L.E.A.R.™, the Question Funnel™ and the Question Architecture System™—to support preparation, discovery, questioning, evidence communication and reflective improvement. These tools are explained within their proper contexts in ACC and should be applied with professional judgment rather than as inflexible scripts.</p>
    <div className="tool-names"><span>T.R.A.C.™</span><span>SPIN™</span><span>C.L.E.A.R.™</span><span>Question Funnel™</span><span>Question Architecture System™</span></div>
    <p className="pathway-note">Reflection and learning support only. Not psychometric testing, a certification programme or a substitute for organisational performance review.</p>
  </section>
}
