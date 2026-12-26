import { capabilityAreas } from '../../content/capabilityAreas'
import styles from './style.module.css'
export function CapabilityList() {
  return (
    <div className={`ecosystem-list ${styles.list}`}>
      {capabilityAreas.map((item) => (
        <a className="ecosystem-row" href={item.href} key={item.number}>
          <span className="row-number">{item.number}</span>
          <span className="row-name">{item.name}</span>
          <span className="row-status">{item.status}</span>
          <span className="row-arrow" aria-hidden="true">
            ↗
          </span>
        </a>
      ))}
    </div>
  )
}
