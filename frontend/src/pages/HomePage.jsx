import React from 'react'
import { useQuery } from 'react-query'
import { useTranslation } from 'react-i18next'
import { publicAPI } from '../services/api'
import AnnouncementModal from '../components/AnnouncementModal'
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
    () => publicAPI.getFirstPage(true)
  )

  const { data: announcementData } = useQuery(
    'latest-announcement',
    () => publicAPI.getLatestAnnouncement(),
    { retry: false }
  )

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
      {/* ── Hero — Index posture: the lineup IS the content ── */}
      <section className="hero-section">
        <div className="container">
          <div className="hero-head">
            <h1>{t('home.hero.title')}</h1>
            <p className="lead">{t('home.hero.subtitle')}</p>
          </div>

          <div className="hero-search" style={{ position: 'relative' }}>
            <input
              ref={searchInputRef}
              type="text"
              placeholder={t('home.hero.searchPlaceholder')}
              value={searchTerm}
              onFocus={() => {
                const newSuggestions = getSuggestions(searchTerm, searchInputRef.current?.selectionStart || 0, availableFields)
                setSuggestions(newSuggestions)
                setShowDropdown(newSuggestions.length > 0)
              }}
              onBlur={() => {
                // Delay to allow click on dropdown item to register
                setTimeout(() => setShowDropdown(false), 150)
              }}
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

          <div className="hero-stats">
            <div className="hero-stat">
              <span className="hero-stat-number num">{totalCountLabel}</span>
              <span className="hero-stat-label">{t('home.hero.statActive')}</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-number num">{sourcesLabel}</span>
              <span className="hero-stat-label">{t('home.hero.statPlatforms')}</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-number">{t('home.hero.statUpdateValue')}</span>
              <span className="hero-stat-label">{t('home.hero.statUpdateLabel')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Event Listing — rows under the heavy rule ── */}
      <EventListing searchTerm={searchTerm} onSearchTermChange={setSearchTerm} />

      {/* ── Announcement Modal ── */}
      {announcement && !isPrerenderPass && <AnnouncementModal announcement={announcement} />}
    </>
  )
}

export default HomePage
