import React, { Suspense, lazy } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ThemeToggle from './ThemeToggle'
import LanguageToggle from './LanguageToggle'

const SupportModal = lazy(() => import('./SupportModal'))

const Header = () => {
  const { t } = useTranslation()
  const [showSupport, setShowSupport] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const location = useLocation()

  const NAV_LINKS = [
    { to: '/', label: t('nav.discoverLinks.all') },
    { to: '/takvim', label: t('nav.discoverLinks.calendar') },
    { to: '/hackathonlar', label: t('nav.discoverLinks.hackathons') },
    { to: '/bootcamplar', label: t('nav.discoverLinks.bootcamps') },
    { to: '/blog', label: t('nav.contentLinks.weeklyGuide') },
  ]

  React.useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  React.useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen])

  const isActive = path => path === '/'
    ? location.pathname === '/'
    : location.pathname.startsWith(path)

  return (
    <>
      {mobileOpen && <div className="nav-overlay" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
      <header className="main-header">
        <div className="container header-shell">
          <Link to="/" className="logo-link" aria-label={t('header.logoAlt')}>
            TechEventRadar
          </Link>

          <nav className={`header-nav ${mobileOpen ? 'open' : ''}`} aria-label={t('nav.mainMenu')}>
            {NAV_LINKS.map(link => (
              <Link
                key={link.to}
                to={link.to}
                className={isActive(link.to) ? 'active' : ''}
              >
                {link.label}
              </Link>
            ))}

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginLeft: 'var(--space-lg)' }}>
              <LanguageToggle />
              <ThemeToggle />
              <Link to="/etkinlik-talep" className="btn btn--primary">
                {t('nav.addEvent')}
              </Link>
            </div>
          </nav>

          <button className="nav-mobile-toggle" onClick={() => setMobileOpen(value => !value)} aria-expanded={mobileOpen} aria-label={t('nav.menuToggle')}>
            <i className={`fas fa-${mobileOpen ? 'times' : 'bars'}`} />
          </button>
        </div>
        {showSupport && (
          <Suspense fallback={null}>
            <SupportModal show={showSupport} handleClose={() => setShowSupport(false)} />
          </Suspense>
        )}
      </header>
    </>
  )
}

export default Header
