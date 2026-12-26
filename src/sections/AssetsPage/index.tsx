import { PageFrame } from '../../components/PageFrame'
import styles from './style.module.css'
import { CapabilityList } from '../../components/CapabilityList'
export function AssetsPage() {
  return (
    <PageFrame
      eyebrow="Intellectual assets"
      title="Tools for capability, at different stages of development."
      intro="Explore professional learning assets and developmental tools. Readiness status is stated alongside each item."
    >
      <section className={`content-section wrap ${styles.content}`}>
        <CapabilityList />
        <p className="content-note">
          Workbooks and future learning pathways remain prototypes. No pilot, calibration,
          effectiveness or certification claim is made.
        </p>
      </section>
    </PageFrame>
  )
}
