import { describe, test, expect } from 'vitest'
import { getSuggestions } from './autocomplete'

const availableFields = ['title', 'description', 'location', 'source', 'tags', 'date', 'free', 'tech']

describe('getSuggestions', () => {
  test('suggests field names at start of query', () => {
    const suggestions = getSuggestions('', 0, availableFields)
    expect(suggestions).toHaveLength(9) // 8 fields + NOT
    expect(suggestions[0]).toEqual({ label: 'title:', value: 'title:', type: 'field' })
  })

  test('suggests operators after field:value', () => {
    const suggestions = getSuggestions('location: Istanbul ', 19, availableFields)
    expect(suggestions).toHaveLength(2)
    expect(suggestions).toContainEqual({ label: 'AND', value: 'AND', type: 'operator' })
    expect(suggestions).toContainEqual({ label: 'OR', value: 'OR', type: 'operator' })
  })

  test('suggests field names after AND', () => {
    const suggestions = getSuggestions('location: Istanbul AND ', 23, availableFields)
    expect(suggestions).toHaveLength(9) // 8 fields + NOT
    expect(suggestions[0].type).toBe('field')
  })

  test('suggests NOT at start of query', () => {
    const suggestions = getSuggestions('', 0, availableFields)
    expect(suggestions).toContainEqual({ label: 'NOT', value: 'NOT', type: 'operator' })
  })

  test('filters suggestions by prefix', () => {
    const suggestions = getSuggestions('loc', 3, availableFields)
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0].value).toBe('location:')
  })

  test('suggests after OR operator', () => {
    const suggestions = getSuggestions('title: workshop OR ', 19, availableFields)
    expect(suggestions).toHaveLength(9)
  })

  test('suggests after NOT operator', () => {
    const suggestions = getSuggestions('NOT ', 4, availableFields)
    expect(suggestions).toHaveLength(9)
  })

  test('suggests after opening parenthesis', () => {
    const suggestions = getSuggestions('(', 1, availableFields)
    expect(suggestions).toHaveLength(9)
  })

  test('no suggestions in middle of value', () => {
    const suggestions = getSuggestions('location: Istan', 15, availableFields)
    expect(suggestions).toHaveLength(0)
  })

  test('case-insensitive prefix matching', () => {
    const suggestions = getSuggestions('LOC', 3, availableFields)
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0].value).toBe('location:')
  })
})
