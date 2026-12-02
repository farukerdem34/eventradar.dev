import React from 'react'
import { useQuery } from 'react-query'
import { useTranslation } from 'react-i18next'
import { publicAPI } from '../services/api'
import AnnouncementModal from '../components/AnnouncementModal'
import ChannelsBanner from '../components/ChannelsBanner'
import EventListing from '../components/EventListing'
import AutocompleteDropdown from '../components/AutocompleteDropdown'
import useSources from '../hooks/useSources'
import { getSuggestions } from '../utils/kql/autocomplete'

const HomePage = () => {
  const { t } = useTranslation()
  const params = new URLSearchParams(window.location.search)
  const [searchTerm, setSearchTerm] = React.useState(params.get('q') || '')
  const [suggestions, setSuggestions] = React.useState([])
  const [selectedIndex, setSelectedIndex] = React.useState(-1)
  const [showDropdown, setShowDropdown] = React.useState(false)
  const searchInputRef = React.useRef(null)
  const { sources, isSuccess: sourcesLoaded } = useSources()
  const isPrerenderPass = params.get('__prerender') === '1'

  const availableFields = ['title', 'description', 'location', 'source', 'tags', 'date', 'free', 'tech']

  const { data: eventsData } = useQuery(
    'events',
    () => publicAPI.getAllEvents(true)
  )

  const { data: announcementData } = useQuery(
    'latest-announcement',
    () => publicAPI.getLatestAnnouncement(),
    { retry: false }
  )

  // Until the fetches settle (or if they fail) there is no real figure, so show
  // a dash rather than "0+" / "0", which readers take for an empty site.
  const totalCount = eventsData?.data?.total_count
  const totalCountLabel = typeof totalCount === 'number' ? String(totalCount) : '—'
  const sourcesLabel = sourcesLoaded ? sources.length : '—'
  const announcement = announcementData?.data

  const handleSelectSuggestion = (suggestion) => {
    const input = searchInputRef.current
    if (!input) return

    const cursorPos = input.selectionStart
    const beforeCursor = searchTerm.slice(0, cursorPos)
    const afterCursor = searchTerm.slice(cursorPos)

    // Find the start of the current word
    const lastSpace = beforeCursor.lastIndexOf(' ')
    const lastParen = beforeCursor.lastIndexOf('(')
    const wordStart = Math.max(lastSpace, lastParen) + 1

    const newSearchTerm = searchTerm.slice(0, wordStart) + suggestion.value + ' ' + afterCursor
    setSearchTerm(newSearchTerm)
    setShowDropdown(false)

    // Move cursor to end of inserted suggestion
    setTimeout(() => {
      const newPos = wordStart + suggestion.value.length + 1
      input.setSelectionRange(newPos, newPos)
      input.focus()
    }, 0)
  }

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────── */}
      <section className="hero-section">
        <div className="hero-glow hero-glow--blue" />
        <div className="hero-glow hero-glow--purple" />
        <div className="hero-grid" />

        <div className="container">
          <div className="hero-content">
            <div className="hero-badge">
              <i className="fas fa-bolt"></i>
              {t('home.hero.badge')}
            </div>

            <h1 className="hero-title">
              {t('home.hero.titleLine1')}<br />
              <span className="gradient-text">{t('home.hero.titleLine2')}</span> {t('home.hero.titleSuffix')}
            </h1>

            <p className="hero-subtitle">
              {t('home.hero.subtitle')}
            </p>

            {/* Quick search */}
            <div className="hero-search" style={{ position: 'relative' }}>
              <i className="fas fa-search hero-search-icon"></i>
              <input
                ref={searchInputRef}
                type="text"
                className="hero-search-input"
                placeholder={t('home.hero.searchPlaceholder')}
                value={searchTerm}
                onChange={e => {
                  setSearchTerm(e.target.value)
                  const newSuggestions = getSuggestions(e.target.value, e.target.selectionStart, availableFields)
                  setSuggestions(newSuggestions)
                  setShowDropdown(newSuggestions.length > 0)
                  setSelectedIndex(-1)
                }}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setSelectedIndex(prev => Math.min(prev + 1, suggestions.length - 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setSelectedIndex(prev => Math.max(prev - 1, -1))
                  } else if (e.key === 'Tab' || e.key === 'Enter') {
                    if (selectedIndex >= 0 && suggestions[selectedIndex]) {
                      e.preventDefault()
                      handleSelectSuggestion(suggestions[selectedIndex])
                    }
                  } else if (e.key === 'Escape') {
                    setShowDropdown(false)
                  }
                }}
              />
              <AutocompleteDropdown
                suggestions={suggestions}
                selectedIndex={selectedIndex}
                onSelect={handleSelectSuggestion}
                visible={showDropdown}
              />
            </div>

            {/* Stats */}
            <div className="hero-stats">
              <div className="hero-stat">
                <span className="hero-stat-number">{totalCountLabel}</span>
                <span className="hero-stat-label">{t('home.hero.statActive')}</span>
              </div>
              <div className="hero-stat-divider" />
              <div className="hero-stat">
                <span className="hero-stat-number">{sourcesLabel}</span>
                <span className="hero-stat-label">{t('home.hero.statPlatforms')}</span>
              </div>
              <div className="hero-stat-divider" />
              <div className="hero-stat">
                <span className="hero-stat-number">{t('home.hero.statUpdateValue')}</span>
                <span className="hero-stat-label">{t('home.hero.statUpdateLabel')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Main content ─────────────────────────────────── */}
      <EventListing searchTerm={searchTerm} onSearchTermChange={setSearchTerm} />

      {/* ── Channel discovery ────────────────────────────── */}
      <ChannelsBanner />

      {/*
        AnnouncementModal reveals itself via a post-mount setTimeout, so its
        rendered output legitimately differs between "settled" (what the
        prerender snapshot captures) and "just mounted" (the client's first
        hydration render) — an unavoidable mismatch for any timer-driven UI
        under snapshot-based prerendering (see docs/adr/0006-prerender-poc.md).
        The prerender script navigates with ?__prerender=1; skipping the
        modal in that pass keeps the snapshot in the same state the client's
        first render starts from, so hydration has nothing to reconcile here
        and the timer-driven reveal happens the same way it always did.
      */}
      {announcement && !isPrerenderPass && <AnnouncementModal announcement={announcement} />}
    </>
  )
}

export default HomePage
