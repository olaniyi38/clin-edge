import { useEffect } from 'react'
import './App.css'
import { HomePage } from './sections/HomePage'
import { ACCPage } from './sections/ACCPage'
import { ArticlePage } from './sections/ArticlePage'
import { ContactPage } from './sections/ContactPage'
import { InsightsPage } from './sections/InsightsPage'
import { EvidencePage } from './sections/EvidencePage'
import { ESESAPage } from './sections/ESESAPage'
import { PsrSystemPage } from './sections/PsrSystemPage'
import { CapabilityPage } from './sections/CapabilityPage'
import { AboutPage } from './sections/AboutPage'
import { AssetsPage } from './sections/AssetsPage'
import { PolicyPage } from './sections/PolicyPage'
import { CheckoutPage } from './sections/CheckoutPage'
import { NotFoundPage } from './sections/NotFoundPage'

const pageTitles: Record<string, string> = {
  '/': 'The Edge Academy — Evolve Beyond',
  '/about': 'About — The Edge Academy',
  '/capability-solutions': 'Capability solutions — The Edge Academy',
  '/capability-solutions/psr-capability-system': 'PSR Capability System — The Edge Academy',
  '/intellectual-assets': 'Intellectual assets — The Edge Academy',
  '/intellectual-assets/esesa': 'ESESA™ — The Edge Academy',
  '/intellectual-assets/art-of-clinical-conversations':
    'The Art of Clinical Conversations — The Edge Academy',
  '/research-insights': 'Research and Insights — The Edge Academy',
  '/evidence': 'Evidence — The Edge Academy',
  '/contact': 'Contact — The Edge Academy',
  '/checkout': 'Review ACC checkout — The Edge Academy',
}

function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  useEffect(() => {
    let hashScrollTimer: number | undefined
    if (window.location.hash) {
      const targetId = decodeURIComponent(window.location.hash.slice(1))
      hashScrollTimer = window.setTimeout(() => {
        const target = document.getElementById(targetId)
        if (target)
          window.scrollTo({
            top: target.getBoundingClientRect().top + window.scrollY - 84,
            behavior: 'instant',
          })
      }, 80)
    } else {
      window.scrollTo(0, 0)
    }

    document.title = pageTitles[path] ?? 'The Edge Academy — Evolve Beyond'
    return () => {
      if (hashScrollTimer) window.clearTimeout(hashScrollTimer)
    }
  }, [path])
  if (path === '/') return <HomePage />
  if (path === '/intellectual-assets/art-of-clinical-conversations') return <ACCPage />
  if (path === '/contact') return <ContactPage />
  if (path === '/research-insights') return <InsightsPage />
  if (path.startsWith('/research-insights/')) return <ArticlePage />
  if (path === '/evidence') return <EvidencePage />
  if (path === '/about') return <AboutPage />
  if (path === '/capability-solutions') return <CapabilityPage />
  if (path === '/capability-solutions/psr-capability-system') return <PsrSystemPage />
  if (path === '/intellectual-assets') return <AssetsPage />
  if (path === '/intellectual-assets/esesa') return <ESESAPage />
  if (path === '/checkout') return <CheckoutPage />
  if (path === '/privacy')
    return (
      <PolicyPage
        title="Privacy information"
        description="Privacy details will be published once the actual collection, processors, retention periods, rights and contact channel are approved."
      />
    )
  if (path === '/terms')
    return (
      <PolicyPage
        title="Terms of use"
        description="Approved terms are pending. This site is not currently open for public transactions."
      />
    )
  if (path === '/licence')
    return (
      <PolicyPage
        title="ACC digital edition licence"
        description="Final licence wording, version and effective date require approval before release."
      />
    )
  if (path === '/accessibility')
    return (
      <PolicyPage
        title="Accessibility"
        description="We are working to make this experience accessible. Please report barriers once an operational contact channel is available."
      />
    )
  return <NotFoundPage />
}

export default App
