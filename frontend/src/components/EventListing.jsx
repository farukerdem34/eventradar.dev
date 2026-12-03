import React from 'react'
import { useQuery } from 'react-query'
import { useSearchParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { publicAPI } from '../services/api'
import LoadingSpinner from './LoadingSpinner'
import ErrorMessage from './ErrorMessage'
import SearchError from './SearchError'
import { isPastEvent } from '../utils/eventDates'
import { tokenize } from '../utils/kql/tokenizer'
import { buildAST } from '../utils/kql/ast'
import { evaluate } from '../utils/kql/evaluator'

const formatDate = (dateStr, locale = 'tr-TR') => {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'long', year: 'numeric' }).format(date)
}

const EventListing = ({
  title,
  intro = null,
  extraFilter = null,
  emptyStateText,
  searchTerm: controlledSearchTerm,
  onSearchTermChange,
}) => {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()

  const [internalSearchTerm, setInternalSearchTerm] = React.useState(() => searchParams.get('q') || '')
  const searchTerm = controlledSearchTerm !== undefined ? controlledSearchTerm : internalSearchTerm
  const setSearchTerm = onSearchTermChange || setInternalSearchTerm

  // Sync search term to URL
  React.useEffect(() => {
    const params = {}
    if (searchTerm) params.q = searchTerm
    setSearchParams(params, { replace: true })
  }, [searchTerm, setSearchParams])

  const { data: eventsData, isLoading, error } = useQuery(
    'events',
    () => publicAPI.getAllEvents(true)
  )

  // Parse KQL query
  const { kqlAST, searchError } = React.useMemo(() => {
    if (!searchTerm) {
      return { kqlAST: null, searchError: '' }
    }
    try {
      const tokens = tokenize(searchTerm)
      const ast = buildAST(tokens)
      return { kqlAST: ast, searchError: '' }
    } catch (err) {
      return { kqlAST: null, searchError: err.message }
    }
  }, [searchTerm])

  if (isLoading) return <LoadingSpinner />
  if (error) return <ErrorMessage message={t('eventListing.loadError')} />

  const allEvents = eventsData?.data?.events || []

  const filteredEvents = allEvents.filter(event => {
    if (isPastEvent(event)) return false

    // Apply KQL filter if query is valid
    if (kqlAST) {
      const matches = evaluate(kqlAST, [event])
      if (matches.length === 0) return false
    }

    if (extraFilter && !extraFilter(event)) return false
    return true
  }).sort((a, b) => {
    const pinnedA = a.source === 'Admin' && !isPastEvent(a)
    const pinnedB = b.source === 'Admin' && !isPastEvent(b)
    if (pinnedA !== pinnedB) return pinnedA ? -1 : 1
    if (!a.date) return 1
    if (!b.date) return -1
    return new Date(a.date) - new Date(b.date)
  })

  const clearSearch = () => {
    setSearchTerm('')
  }

  return (
    <section className="events-section">
      <div className="container">
        {intro && <div className="mb-4">{intro}</div>}

        {/* Search error */}
        <SearchError message={searchError} />

        {/* Event rows */}
        {filteredEvents.length === 0 ? (
          <div style={{ padding: 'var(--space-3xl) 0', textAlign: 'center' }}>
            <p className="lead" style={{ color: 'var(--color-muted)' }}>
              {emptyStateText || t('eventListing.defaultEmptyStateText')}
            </p>
            {searchTerm && (
              <button className="btn btn--secondary" onClick={clearSearch} style={{ marginTop: 'var(--space-md)' }}>
                {t('eventListing.clearSearch')}
              </button>
            )}
          </div>
        ) : (
          <div>
            {filteredEvents.map(event => (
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
                </div>
              </div>
            ))}
          </div>
        )}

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
