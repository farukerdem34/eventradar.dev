/**
 * KQL Auto-Completion Engine
 * Suggests field names and operators based on cursor position
 */

export function getSuggestions(input, cursorPosition, availableFields) {
  // Get text up to cursor
  const textBeforeCursor = input.slice(0, cursorPosition)

  // Find the current word being typed
  const lastSpaceIndex = textBeforeCursor.lastIndexOf(' ')
  const lastParenIndex = textBeforeCursor.lastIndexOf('(')
  const wordStartIndex = Math.max(lastSpaceIndex, lastParenIndex) + 1
  const currentWord = textBeforeCursor.slice(wordStartIndex).trim()

  // Determine context
  const trimmedBeforeCursor = textBeforeCursor.trim()

  // Empty or just started - suggest all fields + NOT
  if (!trimmedBeforeCursor || trimmedBeforeCursor === currentWord) {
    const fieldSuggestions = availableFields.map(field => ({
      label: `${field}:`,
      value: `${field}:`,
      type: 'field'
    }))
    const notSuggestion = { label: 'NOT', value: 'NOT', type: 'operator' }

    const allSuggestions = [...fieldSuggestions, notSuggestion]

    // Filter by prefix if user is typing
    if (currentWord) {
      const prefix = currentWord.toLowerCase()
      return allSuggestions.filter(s =>
        s.value.toLowerCase().startsWith(prefix) ||
        s.label.toLowerCase().startsWith(prefix)
      )
    }

    return allSuggestions
  }

  // After AND, OR, NOT, or ( - suggest fields + NOT
  const endsWithOperator = /\b(AND|OR|NOT)\s*$/i.test(trimmedBeforeCursor) || trimmedBeforeCursor.endsWith('(')

  if (endsWithOperator) {
    const fieldSuggestions = availableFields.map(field => ({
      label: `${field}:`,
      value: `${field}:`,
      type: 'field'
    }))
    const notSuggestion = { label: 'NOT', value: 'NOT', type: 'operator' }
    const allSuggestions = [...fieldSuggestions, notSuggestion]

    if (currentWord) {
      const prefix = currentWord.toLowerCase()
      return allSuggestions.filter(s =>
        s.value.toLowerCase().startsWith(prefix) ||
        s.label.toLowerCase().startsWith(prefix)
      )
    }

    return allSuggestions
  }

  // After field: value - suggest AND, OR
  // Check if we just completed a field:value pair
  const fieldPattern = /[a-zA-Z_][a-zA-Z0-9_]*:\s*[^\s]+$/
  if (fieldPattern.test(trimmedBeforeCursor) && !currentWord) {
    return [
      { label: 'AND', value: 'AND', type: 'operator' },
      { label: 'OR', value: 'OR', type: 'operator' }
    ]
  }

  // In the middle of typing a value - no suggestions
  if (currentWord && !currentWord.includes(':')) {
    // Check if we're typing a value (after a field:)
    const beforeCurrentWord = textBeforeCursor.slice(0, wordStartIndex).trim()
    if (/:/.test(beforeCurrentWord)) {
      return [] // Typing a value, no suggestions
    }
  }

  return []
}
