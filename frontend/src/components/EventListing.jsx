import React, { useState, useEffect } from 'react'
import { useQuery } from 'react-query'
import { useSearchParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { publicAPI } from '../services/api'
import { EventListingSkeleton } from './Skeletons'
import ErrorMessage from './ErrorMessage'
import SearchError from './SearchError'

const formatDate = (dateStr, locale = 'tr-TR') => {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'long', year: 'numeric' }).format(date)
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

const EventListing = ({
  title,
  intro = null,
  extraFilter = null,
  emptyStateText,
  searchTerm: controlledSearchTerm,
  onSearchTermChange,
  initialTags,
}) => {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()

  const [internalSearchTerm, setInternalSearchTerm] = useState(() => searchParams.get('q') || '')
  const searchTerm = controlledSearchTerm !== undefined ? controlledSearchTerm : internalSearchTerm
  const setSearchTerm = onSearchTermChange || setInternalSearchTerm

  const [page, setPage] = useState(() => parseInt(searchParams.get('page') || '1', 10))
  const [pageSize, setPageSize] = useState(() => parseInt(searchParams.get('page_size') || '10', 10))

  // Sync search term to URL
  useEffect(() => {
    const params = {}
    if (searchTerm) params.q = searchTerm
    if (page > 1) params.page = page.toString()
    if (pageSize !== 10) params.page_size = pageSize.toString()
    setSearchParams(params, { replace: true })
  }, [searchTerm, page, pageSize, setSearchParams])

  const { data: eventsData, isLoading, error } = useQuery(
    ['events', searchTerm, page, pageSize, initialTags],
    () => publicAPI.getEvents(true, page, pageSize, searchTerm, initialTags),
    { keepPreviousData: true }
  )

  if (isLoading && !eventsData) return <EventListingSkeleton />
  if (error) return <ErrorMessage message={t('eventListing.loadError')} />

  const events = eventsData?.data?.events || []
  const total_count = eventsData?.data?.total_count || 0
  const total_pages = eventsData?.data?.total_pages || 0
  const current_page = eventsData?.data?.page || page

  const clearSearch = () => {
    setSearchTerm('')
    setPage(1)
  }

  const goToPage = (newPage) => {
    if (newPage >= 1 && newPage <= total_pages) {
      setPage(newPage)
    }
  }

  const renderPagination = () => {
    if (total_pages <= 1) return null

    const pages = []
    const maxVisible = 7

    let startPage = Math.max(1, current_page - Math.floor(maxVisible / 2))
    let endPage = Math.min(total_pages, startPage + maxVisible - 1)

    if (endPage - startPage + 1 < maxVisible) {
      startPage = Math.max(1, endPage - maxVisible + 1)
    }

    if (startPage > 1) {
      pages.push(
        <button key="first" className="btn btn--secondary" onClick={() => goToPage(1)}>1</button>
      )
      if (startPage > 2) {
        pages.push(<span key="start-ellipsis" className="pagination-ellipsis">...</span>)
      }
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(
        <button
          key={i}
          className={`btn ${i === current_page ? 'btn--primary' : 'btn--secondary'}`}
          onClick={() => goToPage(i)}
          aria-current={i === current_page ? 'page' : undefined}
        >
          {i}
        </button>
      )
    }

    if (endPage < total_pages) {
      if (endPage < total_pages - 1) {
        pages.push(<span key="end-ellipsis" className="pagination-ellipsis">...</span>)
      }
      pages.push(
        <button key="last" className="btn btn--secondary" onClick={() => goToPage(total_pages)}>{total_pages}</button>
      )
    }

    return (
      <div className="pagination" style={{ display: 'flex', gap: 'var(--space-xs)', marginTop: 'var(--space-xl)', justifyContent: 'center', flexWrap: 'wrap' }}>
        {current_page > 1 && (
          <button className="btn btn--secondary" onClick={() => goToPage(current_page - 1)}>
            ← {t('eventListing.previousPage')}
          </button>
        )}
        {pages}
        {current_page < total_pages && (
          <button className="btn btn--secondary" onClick={() => goToPage(current_page + 1)}>
            {t('eventListing.nextPage')} →
          </button>
        )}
      </div>
    )
  }

  const renderPageSizeSelector = () => {
    return (
      <div className="page-size-selector" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginTop: 'var(--space-lg)', justifyContent: 'center' }}>
        <label htmlFor="page-size" style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>
          {t('eventListing.eventsPerPage')}:
        </label>
        <select
          id="page-size"
          value={pageSize}
          onChange={(e) => { setPageSize(parseInt(e.target.value, 10)); setPage(1) }}
          style={{ padding: 'var(--space-xs) var(--space-sm)', fontSize: 'var(--text-sm)' }}
        >
          {PAGE_SIZE_OPTIONS.map(size => (
            <option key={size} value={size}>{size}</option>
          ))}
        </select>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>
          ({total_count} {t('eventListing.totalEvents')})
        </span>
      </div>
    )
  }

  return (
    <section className="events-section">
      <div className="container">
        {intro && <div className="mb-4">{intro}</div>}

        {/* Search error */}
        <SearchError message="" />

        {/* Event rows */}
        {events.length === 0 ? (
          <div style={{ padding: 'var(--space-3xl) 0', textAlign: 'center' }}>
            <p className="lead" style={{ color: 'var(--color-muted)' }}>
              {searchTerm ? t('eventListing.noResults') : (emptyStateText || t('eventListing.defaultEmptyStateText'))}
            </p>
            {searchTerm && (
              <button className="btn btn--secondary" onClick={clearSearch} style={{ marginTop: 'var(--space-md)' }}>
                {t('eventListing.clearSearch')}
              </button>
            )}
          </div>
        ) : (
          <div>
            {events.map(event => (
              <div key={event.id} className="event-row">
                <div className="event-row-title">
                  <Link to={`/etkinlik/${event.id}`}>{event.title}</Link>
                  {event.tags && event.tags[0] && (
                    <span className="event-row-tag" style={{ marginLeft: 'var(--space-sm)' }}>
                      {event.tags[0]}
                    </span>
                  )}
                </div>
                <div className="event-row-meta">
                  {event.date && (
                    <span className="event-row-date num">
                      {formatDate(event.date)}
                    </span>
                  )}
                  {event.location && (
                    <span className="event-row-location" title={event.location}>
                      {event.location.length > 20 ? event.location.slice(0, 20) + '…' : event.location}
                    </span>
                  )}
                  {/^https?:\/\//i.test(event.url) && (
                    <a
                      href={event.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-event"
                      aria-label={`${t('eventDetail.goToEvent')}: ${event.title}`}
                    >
                      {t('eventDetail.goToEvent')}
                      <i className="fas fa-external-link-alt" style={{ fontSize: '0.7rem', marginLeft: '6px' }}></i>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {renderPagination()}

        {/* Page size selector */}
        {renderPageSizeSelector()}

        {/* CTA */}
        <div style={{ marginTop: 'var(--space-2xl)', paddingTop: 'var(--space-xl)', borderTop: 'var(--rule-hair) solid var(--color-rule)', textAlign: 'center' }}>
          <p className="lead" style={{ marginBottom: 'var(--space-md)' }}>
            {t('eventListing.ctaText')}
          </p>
          <Link to="/etkinlik-talep" className="btn btn--primary">
            {t('footer.quickLinks.addEvent')}
          </Link>
        </div>
      </div>
    </section>
  )
}

export default EventListing
