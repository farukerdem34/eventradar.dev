import React from 'react'
import { useQuery } from 'react-query'
import { useTranslation } from 'react-i18next'
import { formatDistanceToNow } from 'date-fns'
import { publicAPI } from '../services/api'
import { StatusContentSkeleton } from '../components/Skeletons'
import { useDateLocale } from '../hooks/useDateLocale'

const StatusPage = () => {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const { data, isLoading, error, dataUpdatedAt } = useQuery(
    'platform-status',
    () => publicAPI.getStatus(),
    { refetchInterval: 60_000 }
  )

  const status = data?.data

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-lg-8">

          <div className="d-flex align-items-center gap-3 mb-4">
            <h1 style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--color-ink)', margin: 0 }}>
              {t('status.title')}
            </h1>
            {!isLoading && !error && (
              <span style={{
                background: 'rgba(34,197,94,0.15)',
                color: 'var(--color-success)',
                border: '1px solid rgba(34,197,94,0.3)',
                borderRadius: '999px',
                padding: '2px 12px',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}>
                {t('status.online')}
              </span>
            )}
          </div>

          {isLoading && <StatusContentSkeleton />}

          {error && (
            <div style={{
              padding: '1rem 1.25rem',
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: '10px',
              color: 'var(--color-error)',
              fontSize: '0.9rem',
            }}>
              {t('status.loadError')}
            </div>
          )}

          {status && (
            <>
              {/* Özet kartlar */}
              <div className="row g-3 mb-4">
                <div className="col-6 col-md-4">
                  <StatCard label={t('status.activeEvents')} value={status.active_events} />
                </div>
                <div className="col-6 col-md-4">
                  <StatCard label={t('status.totalEvents')} value={status.total_events} />
                </div>
                <div className="col-6 col-md-4">
                  <StatCard label={t('status.sourceCount')} value={status.scrapers.length} />
                </div>
              </div>

              {/* Scraper tablosu */}
              <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--color-ink-2)', marginBottom: '0.75rem' }}>
                {t('status.dataSources')}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {status.scrapers.map((s) => (
                  <ScraperRow key={s.source} scraper={s} />
                ))}
              </div>

              {dataUpdatedAt > 0 && (
                <p style={{ fontSize: '0.75rem', color: 'var(--color-muted)', marginTop: '1.5rem', textAlign: 'right' }}>
                  {t('status.lastUpdate')}{' '}
                  {formatDistanceToNow(new Date(dataUpdatedAt), { addSuffix: true, locale: dateLocale })}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const StatCard = ({ label, value }) => (
  <div style={{
    background: 'var(--color-paper-2)',
    border: '1px solid var(--color-rule)',
    borderRadius: '10px',
    padding: '1rem',
    textAlign: 'center',
  }}>
    <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--color-accent)' }}>{value}</div>
    <div style={{ fontSize: '0.8rem', color: 'var(--color-muted)', marginTop: '2px' }}>{label}</div>
  </div>
)

const ScraperRow = ({ scraper }) => {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const ok = scraper.status === 'success'
  const lastRun = scraper.last_run
    ? formatDistanceToNow(new Date(scraper.last_run), { addSuffix: true, locale: dateLocale })
    : t('status.unknown')

  return (
    <div style={{
      background: 'var(--color-paper-2)',
      border: '1px solid var(--color-rule)',
      borderRadius: '10px',
      padding: '0.875rem 1rem',
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      flexWrap: 'wrap',
    }}>
      <span style={{
        width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0,
        background: ok ? 'var(--color-success)' : 'var(--color-error)',
        boxShadow: ok ? '0 0 6px rgba(34,197,94,0.53)' : '0 0 6px rgba(239,68,68,0.53)',
      }} />
      <span style={{ fontWeight: 600, color: 'var(--color-ink)', minWidth: '140px', fontSize: '0.9rem' }}>
        {scraper.source}
      </span>
      <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)', marginRight: 'auto' }}>
        {lastRun}
      </span>
      <span style={{ fontSize: '0.8rem', color: 'var(--color-ink-2)' }}>
        {t('status.scraperStats', { newCount: scraper.new_events, foundCount: scraper.events_found })}
      </span>
      <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>
        {scraper.duration_seconds}s
      </span>
      {scraper.error && (
        <div style={{
          width: '100%',
          marginTop: '0.25rem',
          fontSize: '0.75rem',
          color: 'var(--color-error)',
          background: 'rgba(239,68,68,0.07)',
          padding: '0.375rem 0.625rem',
          borderRadius: '6px',
        }}>
          {scraper.error}
        </div>
      )}
    </div>
  )
}

export default StatusPage
