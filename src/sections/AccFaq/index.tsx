import styles from './style.module.css'

const questions = [
  ['Is there a print or hardcover edition?', 'No. This is a digital edition only. No physical or hardcover edition is currently available.'],
  ['What is the price?', 'The founding price is ₦7,500. The stated standard price is ₦10,000 after the founding campaign; campaign dates and checkout are not yet approved for public release.'],
  ['Who is the guide for?', 'Pharmaceutical sales representatives at different stages, including new and experienced representatives, as well as managers, coaches and people entering the role. A pharmacy degree is not required to use the guide.'],
  ['Does it provide scripts or guarantee sales results?', 'It develops preparation, judgment and conversation structure rather than prescribing a guaranteed script. It does not promise sales, prescription growth or any other commercial outcome.'],
  ['Is it a certification or assessment?', 'No. The guide is professional development. Reflection activities are not psychometric tests, certification, or a substitute for organisational performance review.'],
  ['Can I share or resell my copy?', 'The proposed edition is for individual personal use. Sharing, redistribution, resale and public upload are not permitted under the stated licence concept. Final licence terms are pending approval.'],
  ['Can my organisation arrange team access?', 'Organisational access is not yet configured. Contact the team when the organisational enquiry channel is operational; no team price or seat terms are currently published.'],
  ['How do payment and access work?', 'Payment and delivery are not enabled on this site. Do not send payment details. Approved payment, support and access arrangements will be published before release.'],
]

export function AccFaq() {
  return <section className={`acc-section wrap faq-section ${styles.section}`}><p className="eyebrow">13 · Frequently asked questions</p><h2>Clear answers before you decide.</h2><div className="faq-list">{questions.map(([q,a])=><details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div><p className="faq-support">For payment, access or product questions, support channels will be published before transactions open.</p></section>
}
