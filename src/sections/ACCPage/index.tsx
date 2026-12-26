import { Header } from '../SiteHeader'
import { Footer } from '../SiteFooter'
import { AccHero } from '../AccHero'
import { AccConversationContext } from '../AccConversationContext'
import { AccAudience } from '../AccAudience'
import { AccCapabilities } from '../AccCapabilities'
import { AccReasoningPathway } from '../AccReasoningPathway'
import { AccInsideGuide } from '../AccInsideGuide'
import { AccLearningTools } from '../AccLearningTools'
import { AccFieldReality } from '../AccFieldReality'
import { AccOrganisationUse } from '../AccOrganisationUse'
import { AccSelfAwareness } from '../AccSelfAwareness'
import { AccProfessionalReview } from '../AccProfessionalReview'
import { AccAuthorNote } from '../AccAuthorNote'
import { AccOffer } from '../AccOffer'
import { AccFaq } from '../AccFaq'
import { AccClosingAction } from '../AccClosingAction'
import styles from './style.module.css'
export function ACCPage() {
  return <div className={styles.page}><Header/><main className="acc-page">
    <AccHero/>
    <AccConversationContext/>
    <AccAudience/>
    <AccCapabilities/>
    <AccReasoningPathway/>
    <AccInsideGuide/>
    <AccLearningTools/>
    <AccFieldReality/>
    <AccSelfAwareness/>
    <AccOrganisationUse/>
    <AccProfessionalReview/>
    <AccAuthorNote/>
    <AccOffer/>
    <AccFaq/>
    <AccClosingAction/>
  </main><Footer/><a className="sticky-buy" href="#offer"><span>ACC digital edition · ₦7,500</span><strong>Get ACC</strong></a></div>
}
