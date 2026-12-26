import { Header } from '../SiteHeader'
import { Footer } from '../SiteFooter'
import { HomeHero } from '../HomeHero'
import { CapabilityEcosystem } from '../CapabilityEcosystem'
import { DevelopmentMethod } from '../DevelopmentMethod'
import { AccFeature } from '../AccFeature'
import { OrganisationCoaching } from '../OrganisationCoaching'
import { EvidencePreview } from '../EvidencePreview'
import { ResearchPreview } from '../ResearchPreview'
import { CapabilityCTA } from '../CapabilityCTA'
import styles from './style.module.css'
export function HomePage() {
  return (
    <div className={styles.page}>
      <Header />
      <main>
        <HomeHero />
        <AccFeature />
        <CapabilityEcosystem />
        <DevelopmentMethod />
        <OrganisationCoaching />
        <EvidencePreview />
        <ResearchPreview />
        <CapabilityCTA />
      </main>
      <Footer />
    </div>
  )
}
