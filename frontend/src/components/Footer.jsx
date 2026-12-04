import React from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import useSources from '../hooks/useSources'
import { publicAPI } from '../services/api'
import { buildApiUrl } from '../utils/apiUrl'
import { getErrorMessage } from '../utils/errorMessage'
import PushNotificationToggle from './PushNotificationToggle'

const Footer = () => {
  const { t } = useTranslation()
  const { sources } = useSources()
  const [email, setEmail] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  const QUICK_LINKS = [
    { to: '/', label: t('footer.quickLinks.home') },
    { to: '/egitim-kaynaklari', label: t('footer.quickLinks.freeTrainings') },
    { to: '/oneri-sikayet', label: t('footer.quickLinks.feedback') },
    { to: '/etkinlik-talep', label: t('footer.quickLinks.addEvent') },
    { to: '/oneri-sikayet?tip=kaldirma', label: t('footer.quickLinks.takedown') },
  ]

  const handleSubscribe = async (e) => {
    e.preventDefault()
    if (!email) return
    setSubmitting(true)
    try {
      const { data } = await publicAPI.subscribeEmail(email)
      toast.success(data.message || t('footer.subscribeSuccess'))
      setEmail('')
    } catch (err) {
      toast.error(getErrorMessage(err, t('footer.subscribeError')))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <footer className="main-footer">
      <div className="container">
        <div className="footer-shell">
          <div>
            <div className="footer-wordmark">TechEventRadar</div>
            <p style={{ color: 'var(--color-muted)', maxWidth: 280, marginBottom: 'var(--space-md)' }}>
              {t('footer.tagline')}
            </p>
            <form onSubmit={handleSubscribe} style={{ display: 'flex', gap: 'var(--space-xs)', maxWidth: 320 }}>
              <input
                type="email"
                required
                placeholder={t('footer.emailPlaceholder')}
                value={email}
                onChange={e => setEmail(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: 'var(--space-sm) var(--space-md)',
                  background: 'var(--color-paper)',
                  border: 'var(--rule-hair) solid var(--color-rule-2)',
                  color: 'var(--color-ink)',
                  fontSize: 'var(--text-sm)',
                  outline: 'none',
                  minHeight: '48px',
                }}
              />
              <button
                type="submit"
                disabled={submitting}
                className="btn btn--primary"
              >
                {submitting ? t('footer.subscribing') : t('footer.subscribeButton')}
              </button>
            </form>
            <div style={{ marginTop: 'var(--space-md)' }}>
              <PushNotificationToggle />
            </div>
          </div>

          <div className="footer-links">
            <span className="meta" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)', display: 'block' }}>
              {t('footer.pagesHeading')}
            </span>
            {QUICK_LINKS.map(({ to, label }) => (
              <Link key={to} to={to}>{label}</Link>
            ))}
          </div>

          <div className="footer-links">
            <span className="meta" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)', display: 'block' }}>
              {t('footer.sourcesHeading')}
            </span>
            {sources.map(source => (
              <a key={source.key} href={source.website} target="_blank" rel="noopener noreferrer">
                {source.name}
              </a>
            ))}
          </div>

          <div className="footer-links">
            <span className="meta" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)', display: 'block' }}>
              {t('footer.followHeading')}
            </span>
            <a href="https://github.com/farukerdem34/eventradar.dev" target="_blank" rel="noopener noreferrer" aria-label={t('footer.githubAria')}>
              GitHub
            </a>
            <a href="mailto:faruk.omer.erdem@proton.me" aria-label={t('footer.emailAria')}>
              Email
            </a>
            <a href="https://t.me/eventradar_tr" target="_blank" rel="noopener noreferrer" aria-label={t('footer.telegramAria')}>
              Telegram
            </a>
            <a href={buildApiUrl('/events/rss')} target="_blank" rel="noopener noreferrer" aria-label={t('footer.rssAria')}>
              RSS
            </a>
          </div>
        </div>

        <div className="footer-legal">
          <p>{t('footer.copyright', { year: new Date().getFullYear() })}</p>
        </div>

        <div className="footer-credits" data-credits>
          <p>Photographs: <a href="https://commons.wikimedia.org/wiki/File:Backlit_keyboard.jpg">Colin</a> (CC BY-SA 4.0, Wikimedia Commons)</p>
        </div>
      </div>
    </footer>
  )
}

export default Footer
