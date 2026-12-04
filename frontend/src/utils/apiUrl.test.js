import { describe, expect, it } from 'vitest'
import { buildApiUrl, resolveApiBaseUrl } from './apiUrl'

describe('resolveApiBaseUrl', () => {
  it('defaults to /api when unset or empty', () => {
    expect(resolveApiBaseUrl(undefined)).toBe('/api')
    expect(resolveApiBaseUrl('')).toBe('/api')
    expect(resolveApiBaseUrl('   ')).toBe('/api')
  })

  it('preserves /api and trims trailing slashes', () => {
    expect(resolveApiBaseUrl('/api')).toBe('/api')
    expect(resolveApiBaseUrl('/api/')).toBe('/api')
  })

  it('appends /api to origin URLs and strips trailing slashes', () => {
    expect(resolveApiBaseUrl('http://localhost:8000')).toBe('http://localhost:8000/api')
    expect(resolveApiBaseUrl('http://localhost:8000/')).toBe('http://localhost:8000/api')
    expect(resolveApiBaseUrl('https://api.eventradar.dev///')).toBe('https://api.eventradar.dev/api')
  })

  it('does not duplicate /api if already present', () => {
    expect(resolveApiBaseUrl('https://api.eventradar.dev/api')).toBe('https://api.eventradar.dev/api')
    expect(resolveApiBaseUrl('https://api.eventradar.dev/api/')).toBe('https://api.eventradar.dev/api')
  })
})

describe('buildApiUrl', () => {
  it('joins base URL and path with or without leading slash', () => {
    expect(buildApiUrl('/events/rss', '/api')).toBe('/api/events/rss')
    expect(buildApiUrl('events/rss', '/api')).toBe('/api/events/rss')
    expect(buildApiUrl('/events/calendar.ics', 'https://api.eventradar.dev/api')).toBe(
      'https://api.eventradar.dev/api/events/calendar.ics'
    )
  })
})
