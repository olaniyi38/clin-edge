import type { IconType } from 'react-icons'
import {
  PiBriefcase,
  PiCertificate,
  PiChartLineUp,
  PiGraduationCap,
  PiPackage,
} from 'react-icons/pi'
import chart2 from '../../assets/chart2.jpg'
import styles from './style.module.css'

type ServicePillar = {
  title: string
  description: string
  icon: IconType
}

const servicePillars: ServicePillar[] = [
  {
    title: 'Pharma Brand Revitalisation',
    description:
      'We diagnose underperforming brands, rebuild relevance, and align brand identity with clinical value, compliance, and market access strategy.',
    icon: PiChartLineUp,
  },
  {
    title: 'Workforce Strategy',
    description:
      'We help pharmaceutical companies close HR gaps with industry-trained candidates and onboarding programmes that strengthen team readiness.',
    icon: PiBriefcase,
  },
  {
    title: 'Strategic Skills Development',
    description:
      'We design training and coaching programmes that elevate competencies across sales, marketing, and leadership teams.',
    icon: PiGraduationCap,
  },
  {
    title: 'Product And Brand Evolution',
    description:
      'We guide products from molecule opportunity and brand mapping through launch, adoption, commercialization, and market leadership.',
    icon: PiPackage,
  },
  {
    title: 'Regulatory Advisory',
    description:
      'We support product registration and regulatory affairs, from dossier preparation to market authorization strategy.',
    icon: PiCertificate,
  },
]

export function WhatWeDo() {
  return (
    <section className={styles.ServicesSection} id="what-we-do" aria-labelledby="services-heading">
      <div className={styles.Inner}>
        <div className={styles.ContentColumn}>
          <div className={styles.SectionHeading}>
            <p>Services</p>
            <h2 id="services-heading">What We Do</h2>
          </div>

          <div className={styles.ServiceGrid}>
            {servicePillars.map(({ title, description, icon: Icon }) => (
              <article className={styles.ServiceCard} key={title}>
                <Icon className={styles.ServiceIcon} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>

        <div className={styles.VisualColumn}>
          <div className={styles.ImageCard}>
            <img src={chart2} alt="Pharmaceutical growth strategy and market performance" />
          </div>
        </div>
      </div>
    </section>
  )
}
