/**
 * Resolve the API base URL from VITE_API_URL (defaulting to '/api').
 *
 * Accepts empty/unset values (same-origin proxy), full origins with or
 * without a trailing slash, or URLs that already end with '/api'.
 */
export function resolveApiBaseUrl(rawUrl = import.meta.env.VITE_API_URL) {
  const cleaned = (rawUrl ?? '').trim().replace(/\/+$/, '')
  if (!cleaned) return '/api'
  if (cleaned === '/api' || cleaned.endsWith('/api')) return cleaned
  return `${cleaned}/api`
}

export const API_BASE_URL = resolveApiBaseUrl()

/**
 * Build a full API endpoint URL for direct browser links (e.g. RSS, ICS).
 */
export function buildApiUrl(path, baseUrl = API_BASE_URL) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${baseUrl}${normalizedPath}`
}
