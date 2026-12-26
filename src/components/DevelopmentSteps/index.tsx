import { developmentMethod } from '../../content/developmentMethod'
import styles from './style.module.css'

export function DevelopmentSteps({ detailed = false }: { detailed?: boolean }) {
  if (!detailed) {
    return (
      <ol className="method-flow" aria-label="Capability development method">
        {developmentMethod.map((step, index) => (
          <li key={step.name}>
            <span className="method-node" aria-hidden="true">
              {index + 1}
            </span>
            <span>{step.name}</span>
          </li>
        ))}
      </ol>
    )
  }

  return (
    <ol className={styles.steps} aria-label="Capability development method">
      {developmentMethod.map((step, index) => (
        <li className={styles.step} key={step.name}>
          <span className={styles.number} aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div>
            <h3>{step.name}</h3>
            <p>{step.description}</p>
            <p className={styles.output}>
              <strong>Intended output:</strong> {step.output}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
