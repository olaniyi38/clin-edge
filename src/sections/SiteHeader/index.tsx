import { useEffect, useRef, useState } from 'react'
import styles from './style.module.css'
const navLinks = [
  { label: 'About', href: '/about' },
  { label: 'Capability solutions', href: '/capability-solutions' },
  { label: 'Intellectual assets', href: '/intellectual-assets' },
  { label: 'Research and Insights', href: '/research-insights' },
  { label: 'Evidence', href: '/evidence' },
  { label: 'Contact', href: '/contact' },
]
const isCurrentPage = (href: string) => location.pathname === href || location.pathname.startsWith(`${href}/`)
export function Header() {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const menu = menuRef.current
    const focusable = menu?.querySelectorAll<HTMLElement>('a, button')
    menu?.querySelector<HTMLElement>('.mobile-get-acc')?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        toggleRef.current?.focus()
      }
      if (event.key === 'Tab' && focusable?.length) {
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open])
  const close = () => setOpen(false)
  return <header className={`site-header ${styles.shell}`}>
    <a className="wordmark" href="/" aria-label="The Edge Academy home"><span>THE EDGE ACADEMY<small>EVOLVE BEYOND</small></span></a>
    <nav className="desktop-nav" aria-label="Main navigation">{navLinks.map(link => <a key={link.href} href={link.href} aria-current={isCurrentPage(link.href) ? 'page' : undefined}>{link.label}</a>)}</nav>
    <a className="header-cta" href="/intellectual-assets/art-of-clinical-conversations#offer">Get ACC</a>
    <button ref={toggleRef} className="menu-toggle" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}><span /><span /></button>
    {open && <div className="menu-scrim" onClick={close} aria-hidden="true" />}
    <nav ref={menuRef} id="mobile-navigation" className={`mobile-nav${open ? ' is-open' : ''}`} aria-label="Mobile navigation" aria-hidden={!open}>
      <div className="mobile-nav-top"><span>Explore</span></div>
      <a className="button button-green mobile-get-acc" href="/intellectual-assets/art-of-clinical-conversations#offer" onClick={close}>Get ACC</a>
      {navLinks.map(link => <a key={link.href} href={link.href} aria-current={isCurrentPage(link.href) ? 'page' : undefined} onClick={close}>{link.label}<span aria-hidden="true">↗</span></a>)}
      <button className="mobile-nav-close" onClick={close}>Close navigation <span aria-hidden="true">×</span></button>
    </nav>
  </header>
}
