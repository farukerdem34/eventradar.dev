import { describe, test, expect } from 'vitest'
import { tokenize } from './tokenizer'

describe('tokenize', () => {
  test('tokenizes field:value', () => {
    const tokens = tokenize('location: Istanbul')
    expect(tokens).toEqual([
      { type: 'FIELD', value: 'location', position: 0 },
      { type: 'COLON', value: ':', position: 8 },
      { type: 'VALUE', value: 'Istanbul', position: 10 }
    ])
  })

  test('tokenizes quoted values', () => {
    const tokens = tokenize('title: "yapay zeka"')
    expect(tokens).toEqual([
      { type: 'FIELD', value: 'title', position: 0 },
      { type: 'COLON', value: ':', position: 5 },
      { type: 'VALUE', value: 'yapay zeka', position: 7 }
    ])
  })

  test('tokenizes boolean operators', () => {
    const tokens = tokenize('location: Istanbul AND tags: hackathon')
    expect(tokens).toHaveLength(7)
    expect(tokens[3]).toEqual({ type: 'OPERATOR', value: 'AND', position: 19 })
  })

  test('tokenizes wildcards', () => {
    const tokens = tokenize('title: work*')
    expect(tokens[2]).toEqual({ type: 'VALUE', value: 'work*', position: 7 })
  })

  test('tokenizes range operators', () => {
    const tokens = tokenize('date > 2024-01-01')
    expect(tokens[1]).toEqual({ type: 'COMPARISON', value: '>', position: 5 })
  })

  test('tokenizes parentheses', () => {
    const tokens = tokenize('(title: workshop OR title: seminar)')
    expect(tokens[0]).toEqual({ type: 'LPAREN', value: '(', position: 0 })
    expect(tokens[tokens.length - 1]).toEqual({ type: 'RPAREN', value: ')', position: 34 })
  })

  test('tokenizes bare terms', () => {
    const tokens = tokenize('workshop')
    expect(tokens).toEqual([
      { type: 'VALUE', value: 'workshop', position: 0 }
    ])
  })

  test('throws on unterminated quote', () => {
    expect(() => tokenize('title: "unterminated')).toThrow('Unterminated quote at position 7')
  })
})
