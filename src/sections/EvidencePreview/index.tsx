import styles from './style.module.css'


export function EvidencePreview() {
  return <section className={`proof-section section-cream ${styles.section}`}><div className="wrap proof-grid"><div><p className="eyebrow">Evidence, carefully stated</p><h2>What we can say.<br/>What remains to be shown.</h2></div><div className="proof-items"><p><span>01</span><strong>ACC is a completed professional-development asset.</strong><small>Completion does not mean independently validated effectiveness.</small></p><p><span>02</span><strong>ESESA™ is in development and validation as a developmental self-assessment.</strong><small>It is not a psychometric or employment-selection instrument.</small></p><p><span>03</span><strong>The PSR Capability System is in development and validation.</strong><small>No national standard, certification or validated system claim is made.</small></p><a className="text-link" href="/evidence">Read the evidence register <span aria-hidden="true">↗</span></a></div></div></section>
}
