import React from 'react'
import { useQuery } from 'react-query'
import { useSearchParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { publicAPI } from '../services/api'
import LoadingSpinner from './LoadingSpinner'
import ErrorMessage from './ErrorMessage'
import SearchError from './SearchError'
import TagBadge, { TAG_STYLES } from './TagBadge'
import { readSavedFilters, saveFilters, useFavorites } from '../hooks/useBrowserPreferences'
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
  initialTags = [],
  initialLocation = '',
  extraFilter = null,
  emptyStateText,
  searchTerm: controlledSearchTerm,
  onSearchTermChange,
}) => {
  const { t } = useTranslation()
  const params = new URLSearchParams(window.location.search)
  const [searchParams, setSearchParams] = useSearchParams()
  const usesPresetFilters = initialTags.length > 0 || Boolean(initialLocation) || Boolean(extraFilter)
  const savedFilters = React.useMemo(
    () => usesPresetFilters ? {} : readSavedFilters(),
    [usesPresetFilters]
  )
  const { favorites } = useFavorites()

  const [internalSearchTerm, setInternalSearchTerm] = React.useState(() => searchParams.get('q') || '')
  const searchTerm = controlledSearchTerm !== undefined ? controlledSearchTerm : internalSearchTerm
  const setSearchTerm = onSearchTermChange || setInternalSearchTerm
  const [selectedSource, setSelectedSource] = React.useState(() => searchParams.get('source') || savedFilters.source || '')
  const [selectedLocation, setSelectedLocation] = React.useState(() => searchParams.get('location') || initialLocation || savedFilters.location || '')
  const [showPastEvents, setShowPastEvents] = React.useState(() => searchParams.get('past') === '1')
  const [selectedTags, setSelectedTags] = React.useState(() => {
    const fromUrl = searchParams.get('tags')
    return fromUrl ? fromUrl.split(',') : (initialTags.length ? initialTags : savedFilters.tags || [])
  })
  const [freeOnly, setFreeOnly] = React.useState(() => searchParams.has('free') ? searchParams.get('free') === '1' : Boolean(savedFilters.freeOnly))
  const [favoritesOnly, setFavoritesOnly] = React.useState(() => searchParams.get('favorites') === '1')
  const [techOnly, setTechOnly] = React.useState(() => searchParams.get('tech') === '1')
  const [dateFrom, setDateFrom] = React.useState(() => searchParams.get('from') || '')
  const [dateTo, setDateTo] = React.useState(() => searchParams.get('to') || '')

  React.useEffect(() => {
    const params = {}
    if (searchTerm) params.q = searchTerm
    if (selectedSource) params.source = selectedSource
    if (selectedLocation) params.location = selectedLocation
    if (showPastEvents) params.past = '1'
    if (selectedTags.length > 0) params.tags = selectedTags.join(',')
    if (freeOnly) params.free = '1'
    if (favoritesOnly) params.favorites = '1'
    if (techOnly) params.tech = '1'
    if (dateFrom) params.from = dateFrom
    if (dateTo) params.to = dateTo
    setSearchParams(params, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, selectedSource, selectedLocation, showPastEvents, selectedTags, freeOnly, favoritesOnly, techOnly, dateFrom, dateTo])

  React.useEffect(() => {
    if (usesPresetFilters) return
    saveFilters({ source: selectedSource, location: selectedLocation, tags: selectedTags, freeOnly })
  }, [usesPresetFilters, selectedSource, selectedLocation, selectedTags, freeOnly])

  const { data: eventsData, isLoading, error } = useQuery(
    showPastEvents ? 'events-history' : 'events',
    () => publicAPI.getAllEvents(!showPastEvents)
  )

  const filterOptions = React.useMemo(() => {
    if (!eventsData?.data?.events) return { locations: [], sources: [] }
    const events = eventsData.data.events
    const locations = [...new Set(events.map(e => e.location).filter(Boolean))].sort()
    const sources = [...new Set(events.map(e => e.source).filter(Boolean))].sort()
    return { locations, sources }
  }, [eventsData])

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
    if (!showPastEvents && isPastEvent(event)) return false

    // Apply KQL filter if query is valid
    if (kqlAST) {
      const matches = evaluate(kqlAST, [event])
      if (matches.length === 0) return false
    }

    if (selectedSource && event.source !== selectedSource) return false
    if (selectedLocation && event.location !== selectedLocation) return false
    if (selectedTags.length > 0) {
      const eventTags = event.tags || []
      if (!selectedTags.some(t => eventTags.includes(t))) return false
    }
    if (freeOnly) {
      const text = `${event.title || ''} ${event.description || ''}`.toLocaleLowerCase('tr-TR')
      const freeKeywords = ['ücretsiz', 'bedava', 'ücret yok', 'ücret alınmamaktadır', 'katılım ücretsiz']
      if (!freeKeywords.some(k => text.includes(k))) return false
    }
    if (favoritesOnly && !favorites.includes(String(event.id))) return false
    if (techOnly && event.topic === 'general') return false
    if (dateFrom) {
      if (!event.date || new Date(event.date) < new Date(dateFrom)) return false
    }
    if (dateTo) {
      const endOfDay = new Date(dateTo)
      endOfDay.setHours(23, 59, 59, 999)
      if (!event.date || new Date(event.date) > endOfDay) return false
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

  const clearFilters = () => {
    setSearchTerm('')
    setSelectedSource('')
    setSelectedLocation('')
    setShowPastEvents(false)
    setSelectedTags([])
    setFreeOnly(false)
    setFavoritesOnly(false)
    setTechOnly(false)
    setDateFrom('')
    setDateTo('')
  }

  const toggleTag = (name) => {
    setSelectedTags(prev =>
      prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name]
    )
  }

  const hasFilters = searchTerm || selectedSource || selectedLocation || showPastEvents ||
    selectedTags.length > 0 || freeOnly || favoritesOnly || techOnly || dateFrom || dateTo

  return (
    <section className="events-section">
      <div className="container">
        {intro && <div className="mb-4">{intro}</div>}

        {/* Filters */}
        <div className="filter-row">
          <div className="filter-search-wrap">
            <input
              type="text"
              className="filter-input"
              placeholder={t('eventListing.searchPlaceholder')}
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="filter-select-wrap">
            <select
              className="filter-select"
              value={selectedSource}
              onChange={e => setSelectedSource(e.target.value)}
              aria-label={t('eventListing.selectPlatform')}
            >
              <option value="">{t('eventListing.allPlatforms')}</option>
              {filterOptions.sources.map(src => (
                <option key={src} value={src}>{src}</option>
              ))}
            </select>
          </div>

          {filterOptions.locations.length > 0 && (
            <div className="filter-select-wrap">
              <select
                className="filter-select"
                value={selectedLocation}
                onChange={e => setSelectedLocation(e.target.value)}
                aria-label={t('eventListing.selectLocation')}
              >
                <option value="">{t('eventListing.allLocations')}</option>
                {filterOptions.locations.map(loc => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>
          )}

          <label className={`filter-toggle ${showPastEvents ? 'active' : ''}`}>
            <input type="checkbox" checked={showPastEvents} onChange={e => setShowPastEvents(e.target.checked)} />
            {t('eventListing.showPast')}
          </label>

          <label className={`filter-toggle ${freeOnly ? 'active' : ''}`}>
            <input type="checkbox" checked={freeOnly} onChange={e => setFreeOnly(e.target.checked)} />
            {t('eventListing.freeOnly')}
          </label>

          <label className={`filter-toggle ${favoritesOnly ? 'active' : ''}`}>
            <input type="checkbox" checked={favoritesOnly} onChange={e => setFavoritesOnly(e.target.checked)} />
            {t('eventListing.favoritesOnly')}
          </label>

          <label className={`filter-toggle ${techOnly ? 'active' : ''}`}>
            <input type="checkbox" checked={techOnly} onChange={e => setTechOnly(e.target.checked)} />
            {t('eventListing.techOnly')}
          </label>

          <div className="filter-date-range">
            <input type="date" className="filter-select filter-date-input" value={dateFrom} onChange={e => setDateFrom(e.target.value)} aria-label={t('eventListing.dateFrom')} />
            <span style={{ color: 'var(--color-muted)' }}>–</span>
            <input type="date" className="filter-select filter-date-input" value={dateTo} onChange={e => setDateTo(e.target.value)} aria-label={t('eventListing.dateTo')} />
          </div>

          {hasFilters && (
            <button className="filter-toggle" onClick={clearFilters} style={{ color: 'var(--color-error)', borderColor: 'var(--color-error)' }}>
              {t('eventListing.clear')}
            </button>
          )}
        </div>

        <div className="filter-row" style={{ marginTop: 'var(--space-md)', gap: 'var(--space-xs)', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="meta" style={{ color: 'var(--color-muted)', flexShrink: 0 }}>
            {t('eventListing.categoryLabel')}
          </span>
          {Object.keys(TAG_STYLES).map(name => (
            <TagBadge key={name} name={name} selected={selectedTags.includes(name)} clickable onClick={() => toggleTag(name)} />
          ))}
        </div>

        {/* Event rows */}
        {filteredEvents.length === 0 ? (
          <div style={{ padding: 'var(--space-3xl) 0', textAlign: 'center' }}>
            <p className="lead" style={{ color: 'var(--color-muted)' }}>
              {emptyStateText || t('eventListing.defaultEmptyStateText')}
            </p>
            {hasFilters && (
              <button className="btn btn--secondary" onClick={clearFilters} style={{ marginTop: 'var(--space-md)' }}>
                {t('eventListing.clearFilters')}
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
