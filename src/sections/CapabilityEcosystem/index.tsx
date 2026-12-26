import styles from './style.module.css'
import { CapabilityList } from '../../components/CapabilityList'

export function CapabilityEcosystem() {
  return (
    <section className={`ecosystem section-cream ${styles.section}`} id="ecosystem">
      <div className="wrap">
        <div className="section-heading">
          <div>
            <p className="eyebrow">The capability ecosystem</p>
            <h2>
              Designed for the work
              <br />
              pharmaceutical teams do.
            </h2>
          </div>
          <p>
            The Edge Academy builds practical learning resources and capability frameworks for
            pharmaceutical professionals, managers and organisations. Each asset’s development
            status is stated plainly.
          </p>
        </div>
        <CapabilityList />
        <div className="under-development-note">
          <span className="status-dot" /> Development status is shown as it is. Tools in development
          are not presented as validated or ready for organisational decisions.
        </div>
        <a className="text-link ecosystem-follow" href="/intellectual-assets/esesa">
          Follow ESESA™ Progress <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  )
}
