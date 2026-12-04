import React from 'react'
import { useTranslation } from 'react-i18next'
import AdminNav from './admin/AdminNav'

export const SkeletonBlock = ({ width = '100%', height = '1rem', className = '', style = {} }) => (
  <span
    className={`skeleton-block ${className}`.trim()}
    aria-hidden="true"
    style={{ width, height, ...style }}
  />
)

export const SkeletonText = ({
  lines = 3,
  widths = ['100%', '92%', '68%'],
  height = '0.9rem',
  gap = 'var(--space-xs)'
}) => (
  <div className="skeleton-stack" style={{ gap }} aria-hidden="true">
    {Array.from({ length: lines }).map((_, idx) => (
      <SkeletonBlock
        key={idx}
        width={widths[idx % widths.length]}
        height={height}
      />
    ))}
  </div>
)

const SrStatus = ({ label }) => {
  const { t } = useTranslation()
  return (
    <span className="visually-hidden">
      {label || t('common.loading')}
    </span>
  )
}

export const PageShellSkeleton = ({ label }) => (
  <div className="container py-5" role="status" aria-busy="true">
    <SrStatus label={label} />
    <div className="skeleton-stack" style={{ gap: 'var(--space-lg)' }} aria-hidden="true">
      <div className="skeleton-stack" style={{ gap: 'var(--space-sm)' }}>
        <SkeletonBlock width="min(420px, 75%)" height="2.4rem" />
        <SkeletonBlock width="min(560px, 90%)" height="1.15rem" />
      </div>
      <div className="skeleton-card">
        <SkeletonText lines={4} widths={['100%', '94%', '88%', '60%']} />
      </div>
      <div className="skeleton-stack" style={{ gap: 'var(--space-sm)' }}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <SkeletonBlock key={idx} width="100%" height="3.25rem" />
        ))}
      </div>
    </div>
  </div>
)

export const EventListingSkeleton = ({ rows = 6 }) => (
  <section className="events-section" role="status" aria-busy="true">
    <SrStatus />
    <div className="container">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="event-row" aria-hidden="true">
          <div className="event-row-title" style={{ flex: 1, minWidth: 0 }}>
            <SkeletonBlock width={idx % 2 === 0 ? 'min(440px, 78%)' : 'min(360px, 65%)'} height="1.35rem" />
          </div>
          <div className="event-row-meta">
            <SkeletonBlock width="120px" height="1rem" />
            <SkeletonBlock width="96px" height="1rem" />
            <SkeletonBlock width="112px" height="2.25rem" />
          </div>
        </div>
      ))}
    </div>
  </section>
)

export const EventDetailSkeleton = () => (
  <div className="container py-5" role="status" aria-busy="true">
    <SrStatus />
    <div className="row justify-content-center" aria-hidden="true">
      <div className="col-lg-8">
        <SkeletonBlock width="140px" height="1rem" className="mb-4" />
        <div className="skeleton-stack mb-4" style={{ gap: 'var(--space-xs)' }}>
          <SkeletonBlock width="92%" height="2.1rem" />
          <SkeletonBlock width="64%" height="2.1rem" />
        </div>
        <div className="skeleton-row mb-4">
          <SkeletonBlock width="150px" height="1rem" />
          <SkeletonBlock width="130px" height="1rem" />
          <SkeletonBlock width="110px" height="1rem" />
        </div>
        <div className="skeleton-row mb-4" style={{ gap: 'var(--space-xs)' }}>
          <SkeletonBlock width="84px" height="1.65rem" />
          <SkeletonBlock width="96px" height="1.65rem" />
          <SkeletonBlock width="72px" height="1.65rem" />
        </div>
        <div className="skeleton-card mb-5">
          <SkeletonText lines={5} widths={['100%', '96%', '92%', '98%', '70%']} />
        </div>
        <SkeletonBlock width="180px" height="2.85rem" />
      </div>
    </div>
  </div>
)

export const CalendarSkeleton = () => (
  <div className="container py-4" role="status" aria-busy="true">
    <SrStatus />
    <div aria-hidden="true">
      <div className="mb-4 skeleton-stack" style={{ gap: 'var(--space-sm)' }}>
        <SkeletonBlock width="240px" height="2rem" />
        <SkeletonBlock width="min(520px, 88%)" height="1rem" />
        <SkeletonBlock width="190px" height="2.25rem" />
      </div>
      <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
        <div className="skeleton-row" style={{ gap: 'var(--space-xs)' }}>
          <SkeletonBlock width="38px" height="38px" />
          <SkeletonBlock width="160px" height="1.5rem" />
          <SkeletonBlock width="38px" height="38px" />
        </div>
        <SkeletonBlock width="88px" height="38px" />
      </div>
      <div className="skeleton-calendar-grid">
        {Array.from({ length: 35 }).map((_, idx) => (
          <div key={idx} className="skeleton-calendar-cell">
            <SkeletonBlock width="24px" height="0.85rem" />
            {idx % 3 === 0 && <SkeletonBlock width="90%" height="0.85rem" />}
            {idx % 5 === 0 && <SkeletonBlock width="72%" height="0.85rem" />}
          </div>
        ))}
      </div>
    </div>
  </div>
)

export const BlogListSkeleton = ({ count = 4 }) => (
  <div className="container py-5" style={{ maxWidth: 900 }} role="status" aria-busy="true">
    <SrStatus />
    <div aria-hidden="true">
      <div className="skeleton-stack mb-4" style={{ gap: 'var(--space-sm)' }}>
        <SkeletonBlock width="180px" height="2.25rem" />
        <SkeletonBlock width="min(460px, 85%)" height="1.1rem" />
      </div>
      <div style={{ display: 'grid', gap: '1rem' }}>
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="skeleton-card">
            <div className="skeleton-stack" style={{ gap: 'var(--space-sm)' }}>
              <SkeletonBlock width="110px" height="0.85rem" />
              <SkeletonBlock width={idx % 2 === 0 ? '78%' : '65%'} height="1.5rem" />
              <SkeletonText lines={2} widths={['100%', '84%']} />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
)

export const BlogDetailSkeleton = () => (
  <article className="container py-5" style={{ maxWidth: 820 }} role="status" aria-busy="true">
    <SrStatus />
    <div aria-hidden="true">
      <SkeletonBlock width="130px" height="1rem" />
      <div className="skeleton-stack mt-3 mb-3" style={{ gap: 'var(--space-xs)' }}>
        <SkeletonBlock width="90%" height="2.35rem" />
        <SkeletonBlock width="58%" height="2.35rem" />
      </div>
      <SkeletonBlock width="min(620px, 95%)" height="1.25rem" className="mb-4" />
      <div style={{ borderTop: 'var(--rule-hair) solid var(--color-rule)', paddingTop: '1.5rem' }}>
        <SkeletonText lines={7} widths={['100%', '96%', '94%', '88%', '100%', '91%', '62%']} gap="var(--space-sm)" />
      </div>
    </div>
  </article>
)

export const BootcampEventsSkeleton = () => (
  <div className="row g-4" role="status" aria-busy="true">
    <SrStatus />
    {Array.from({ length: 2 }).map((_, idx) => (
      <div key={idx} className="col-lg-6" aria-hidden="true">
        <div className="skeleton-card">
          <div className="skeleton-stack" style={{ gap: 'var(--space-sm)' }}>
            <SkeletonBlock width="78%" height="1.4rem" />
            <SkeletonText lines={2} widths={['92%', '68%']} />
            <SkeletonBlock width="130px" height="2.25rem" />
          </div>
        </div>
      </div>
    ))}
  </div>
)

export const StatusContentSkeleton = () => (
  <div role="status" aria-busy="true">
    <SrStatus />
    <div aria-hidden="true">
      <div className="row g-3 mb-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="col-6 col-md-4">
            <div className="skeleton-card" style={{ padding: 'var(--space-md)' }}>
              <SkeletonBlock width="64px" height="2rem" className="mb-2" />
              <SkeletonBlock width="110px" height="0.9rem" />
            </div>
          </div>
        ))}
      </div>
      <SkeletonBlock width="160px" height="1.15rem" className="mb-3" />
      <div className="skeleton-stack" style={{ gap: 'var(--space-xs)' }}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="skeleton-card" style={{ padding: 'var(--space-sm) var(--space-md)' }}>
            <div className="skeleton-row" style={{ justifyContent: 'space-between' }}>
              <SkeletonBlock width="160px" height="1rem" />
              <SkeletonBlock width="84px" height="1.35rem" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
)

const AdminStatsSkeleton = ({ count = 4 }) => (
  <div className="admin-stats-grid" aria-hidden="true">
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="admin-stat-card">
        <SkeletonBlock width="72px" height="2.2rem" className="mb-2" />
        <SkeletonBlock width="120px" height="0.9rem" />
      </div>
    ))}
  </div>
)

const AdminTablePanelSkeleton = ({ titleWidth = '220px', cols = 5, rows = 6 }) => (
  <section className="admin-panel" aria-hidden="true">
    <div className="admin-panel-head">
      <SkeletonBlock width={titleWidth} height="1.35rem" />
    </div>
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, idx) => (
              <th key={idx}>
                <SkeletonBlock width={idx === 0 ? '110px' : '76px'} height="0.85rem" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <tr key={rowIdx}>
              {Array.from({ length: cols }).map((_, colIdx) => (
                <td key={colIdx}>
                  <SkeletonBlock
                    width={colIdx === 0 ? '82%' : colIdx === cols - 1 ? '88px' : '64%'}
                    height="1rem"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
)

export const AdminDashboardSkeleton = () => (
  <div className="container admin-page" role="status" aria-busy="true">
    <SrStatus label="Dashboard yükleniyor" />
    <AdminNav title="Admin Dashboard" />
    <AdminStatsSkeleton count={4} />
    <div className="admin-tabs" aria-hidden="true">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="admin-tab" style={{ pointerEvents: 'none' }}>
          <SkeletonBlock width="84px" height="1rem" />
        </div>
      ))}
    </div>
    <AdminTablePanelSkeleton titleWidth="200px" cols={5} rows={6} />
  </div>
)

export const AdminQualitySkeleton = () => (
  <div className="container admin-page" role="status" aria-busy="true">
    <SrStatus label="Kalite metrikleri yükleniyor" />
    <AdminNav title="Kaynak Kalitesi" />
    <AdminStatsSkeleton count={2} />
    <AdminTablePanelSkeleton titleWidth="260px" cols={6} rows={6} />
  </div>
)

export const AdminAnalyticsSkeleton = () => (
  <div className="container admin-page" role="status" aria-busy="true">
    <SrStatus label="Analiz verileri yükleniyor" />
    <AdminNav title="Site Trafik Analizi" />
    <AdminStatsSkeleton count={2} />
    <section className="admin-panel" aria-hidden="true">
      <div className="admin-panel-head">
        <SkeletonBlock width="240px" height="1.35rem" />
      </div>
      <div className="admin-panel-body" style={{ height: '380px', display: 'flex', alignItems: 'flex-end', gap: 'var(--space-xs)' }}>
        {[38, 54, 46, 72, 61, 84, 68, 90, 58, 76, 65, 82].map((pct, idx) => (
          <SkeletonBlock key={idx} width="100%" height={`${pct}%`} />
        ))}
      </div>
    </section>
    <AdminTablePanelSkeleton titleWidth="230px" cols={2} rows={5} />
  </div>
)

export const AdminNotificationSkeleton = () => (
  <div className="container admin-page" role="status" aria-busy="true">
    <SrStatus label="Bildirim istatistikleri yükleniyor" />
    <AdminNav title="Akıllı Bildirim Yönetimi" />
    <AdminStatsSkeleton count={4} />
    <section className="admin-panel" aria-hidden="true">
      <div className="admin-panel-head">
        <SkeletonBlock width="220px" height="1.35rem" />
      </div>
      <div className="admin-panel-body skeleton-stack" style={{ gap: 'var(--space-md)' }}>
        <SkeletonBlock width="320px" height="2.75rem" />
        <SkeletonBlock width="100%" height="7.5rem" />
        <SkeletonBlock width="160px" height="2.75rem" />
      </div>
    </section>
  </div>
)
