/**
 * KQL Evaluator
 * Filters events based on AST from KQL queries
 */

const FREE_KEYWORDS = ['ücretsiz', 'bedava', 'ücret yok', 'ücret alınmamaktadır', 'katılım ücretsiz']

function matchesWildcard(text, pattern) {
  // Convert wildcard pattern to regex (substring match, not exact)
  const regexPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&') // escape special regex chars except *
    .replace(/\*/g, '.*') // convert * to .*
  const regex = new RegExp(regexPattern, 'i')
  return regex.test(String(text))
}

function getFieldValue(event, field) {
  // Derived fields
  if (field === 'free') {
    const text = `${event.title || ''} ${event.description || ''}`.toLocaleLowerCase('tr-TR')
    return FREE_KEYWORDS.some(k => text.includes(k)) ? 'true' : 'false'
  }
  if (field === 'tech') {
    return event.topic !== 'general' ? 'true' : 'false'
  }

  // Direct fields
  return event[field]
}

function matchesFieldQuery(event, field, value) {
  const fieldValue = getFieldValue(event, field)

  // Unknown field
  if (fieldValue === undefined || fieldValue === null) {
    return false
  }

  // Array field (e.g., tags)
  if (Array.isArray(fieldValue)) {
    if (value.includes('*')) {
      return fieldValue.some(v => matchesWildcard(String(v), value))
    }
    return fieldValue.some(v => String(v).toLowerCase() === value.toLowerCase())
  }

  // Wildcard match
  if (value.includes('*')) {
    return matchesWildcard(String(fieldValue), value)
  }

  // Boolean comparison
  if (field === 'free' || field === 'tech') {
    return String(fieldValue).toLowerCase() === value.toLowerCase()
  }

  // Text field: substring match (case-insensitive)
  // This handles both exact values and quoted phrases
  if (field === 'title' || field === 'description') {
    return String(fieldValue).toLowerCase().includes(value.toLowerCase())
  }

  // Keyword field: exact match (case-insensitive)
  return String(fieldValue).toLowerCase() === value.toLowerCase()
}

function matchesRangeQuery(event, field, value, comparison) {
  // Date validation (happens before checking event field)
  if (field === 'date') {
    // Validate date format (YYYY-MM-DD)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/
    if (!dateRegex.test(value)) {
      throw new Error('Invalid date format')
    }

    const queryDate = new Date(value)
    if (isNaN(queryDate.getTime())) {
      throw new Error('Invalid date format')
    }

    // Check if the date components match (to catch invalid dates like 2024-13-01)
    const [year, month, day] = value.split('-').map(Number)
    if (queryDate.getFullYear() !== year || queryDate.getMonth() + 1 !== month || queryDate.getDate() !== day) {
      throw new Error('Invalid date format')
    }
  }

  const fieldValue = getFieldValue(event, field)

  if (fieldValue === undefined || fieldValue === null) {
    return false
  }

  // Date comparison
  if (field === 'date') {
    const eventDate = new Date(fieldValue)

    switch (comparison) {
      case '<': return eventDate < new Date(value)
      case '<=': return eventDate <= new Date(value)
      case '>': return eventDate > new Date(value)
      case '>=': return eventDate >= new Date(value)
      default: return false
    }
  }

  // Numeric comparison
  const eventNum = Number(fieldValue)
  const queryNum = Number(value)

  if (isNaN(eventNum) || isNaN(queryNum)) {
    return false
  }

  switch (comparison) {
    case '<': return eventNum < queryNum
    case '<=': return eventNum <= queryNum
    case '>': return eventNum > queryNum
    case '>=': return eventNum >= queryNum
    default: return false
  }
}

function matchesBareTerm(event, value) {
  const searchText = `${event.title || ''} ${event.description || ''}`.toLowerCase()
  return searchText.includes(value.toLowerCase())
}

function evaluateNode(node, event) {
  if (!node) return true

  switch (node.type) {
    case 'FIELD_QUERY':
      return matchesFieldQuery(event, node.field, node.value)

    case 'RANGE_QUERY':
      return matchesRangeQuery(event, node.field, node.value, node.comparison)

    case 'BARE_TERM':
      return matchesBareTerm(event, node.value)

    case 'AND':
      return evaluateNode(node.left, event) && evaluateNode(node.right, event)

    case 'OR':
      return evaluateNode(node.left, event) || evaluateNode(node.right, event)

    case 'NOT':
      return !evaluateNode(node.operand, event)

    default:
      return true
  }
}

export function evaluate(ast, events) {
  if (!ast) return events

  return events.filter(event => evaluateNode(ast, event))
}
