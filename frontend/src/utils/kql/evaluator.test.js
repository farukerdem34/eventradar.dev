import { describe, test, expect } from 'vitest'
import { evaluate } from './evaluator'
import { tokenize } from './tokenizer'
import { buildAST } from './ast'

const mockEvents = [
  { id: 1, title: 'React Workshop', location: 'Istanbul', tags: ['workshop'], description: 'Learn React' },
  { id: 2, title: 'AI Seminar', location: 'Ankara', tags: ['seminar'], description: 'Machine intelligence' }
]

describe('evaluate', () => {
  test('filters by exact field match', () => {
    const tokens = tokenize('location: Istanbul')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(1)
  })

  test('filters by wildcard pattern', () => {
    const tokens = tokenize('title: work*')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('React Workshop')
  })

  test('filters by exact phrase', () => {
    const events = [
      { id: 1, title: 'Introduction to AI', description: 'Learn about artificial intelligence' },
      { id: 2, title: 'AI and ML', description: 'Machine intelligence' }
    ]
    const tokens = tokenize('description: "artificial intelligence"')
    const ast = buildAST(tokens)
    const result = evaluate(ast, events)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(1)
  })

  test('filters with AND operator', () => {
    const tokens = tokenize('location: Istanbul AND tags: workshop')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(1)
  })

  test('filters with OR operator', () => {
    const tokens = tokenize('location: Istanbul OR location: Ankara')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(2)
  })

  test('filters with NOT operator', () => {
    const tokens = tokenize('NOT location: Istanbul')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(1)
    expect(result[0].location).toBe('Ankara')
  })

  test('filters by array field (tags)', () => {
    const tokens = tokenize('tags: workshop')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(1)
    expect(result[0].tags).toContain('workshop')
  })

  test('filters by date range', () => {
    const events = [
      { id: 1, title: 'Past Event', date: '2023-01-01' },
      { id: 2, title: 'Future Event', date: '2025-01-01' }
    ]
    const tokens = tokenize('date > 2024-01-01')
    const ast = buildAST(tokens)
    const result = evaluate(ast, events)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(2)
  })

  test('searches title and description with bare term', () => {
    const events = [
      { id: 1, title: 'React Workshop', description: 'Learn React' },
      { id: 2, title: 'Vue Seminar', description: 'React basics' }
    ]
    const tokens = tokenize('React')
    const ast = buildAST(tokens)
    const result = evaluate(ast, events)
    expect(result).toHaveLength(2)
  })

  test('filters by derived boolean field (free)', () => {
    const events = [
      { id: 1, title: 'Free Event', description: 'Katılım ücretsiz' },
      { id: 2, title: 'Paid Event', description: 'Ücret: 100 TL' }
    ]
    const tokens = tokenize('free: true')
    const ast = buildAST(tokens)
    const result = evaluate(ast, events)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(1)
  })

  test('handles empty input', () => {
    const tokens = tokenize('')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toEqual(mockEvents)
  })

  test('handles unknown field name gracefully', () => {
    const tokens = tokenize('unknownfield: value')
    const ast = buildAST(tokens)
    const result = evaluate(ast, mockEvents)
    expect(result).toHaveLength(0)
  })

  test('handles invalid date in range query', () => {
    const tokens = tokenize('date > 2024-13-01')
    const ast = buildAST(tokens)
    expect(() => evaluate(ast, mockEvents)).toThrow('Invalid date format')
  })

  test('performance: filters 1000 events in < 100ms', () => {
    const largeDataset = Array.from({ length: 1000 }, (_, i) => ({
      id: i,
      title: `Event ${i}`,
      location: i % 2 === 0 ? 'Istanbul' : 'Ankara',
      date: '2024-01-01'
    }))

    const start = performance.now()
    const tokens = tokenize('location: Istanbul AND date > 2023-01-01')
    const ast = buildAST(tokens)
    const result = evaluate(ast, largeDataset)
    const duration = performance.now() - start

    expect(duration).toBeLessThan(100)
    expect(result).toHaveLength(500)
  })
})
