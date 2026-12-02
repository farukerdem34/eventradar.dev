import { describe, test, expect } from 'vitest'
import { buildAST } from './ast'
import { tokenize } from './tokenizer'

describe('buildAST', () => {
  test('builds AST for field:value', () => {
    const tokens = tokenize('location: Istanbul')
    const ast = buildAST(tokens)
    expect(ast).toEqual({
      type: 'FIELD_QUERY',
      field: 'location',
      value: 'Istanbul',
      operator: ':'
    })
  })

  test('builds AST for AND operator', () => {
    const tokens = tokenize('location: Istanbul AND tags: hackathon')
    const ast = buildAST(tokens)
    expect(ast).toEqual({
      type: 'AND',
      left: { type: 'FIELD_QUERY', field: 'location', value: 'Istanbul', operator: ':' },
      right: { type: 'FIELD_QUERY', field: 'tags', value: 'hackathon', operator: ':' }
    })
  })

  test('builds AST for OR operator', () => {
    const tokens = tokenize('title: workshop OR title: seminar')
    const ast = buildAST(tokens)
    expect(ast.type).toBe('OR')
  })

  test('builds AST for NOT operator', () => {
    const tokens = tokenize('NOT source: Admin')
    const ast = buildAST(tokens)
    expect(ast).toEqual({
      type: 'NOT',
      operand: { type: 'FIELD_QUERY', field: 'source', value: 'Admin', operator: ':' }
    })
  })

  test('builds AST for parenthesized expressions', () => {
    const tokens = tokenize('(title: workshop OR title: seminar) AND location: Istanbul')
    const ast = buildAST(tokens)
    expect(ast.type).toBe('AND')
    expect(ast.left.type).toBe('OR')
  })

  test('builds AST for range queries', () => {
    const tokens = tokenize('date > 2024-01-01')
    const ast = buildAST(tokens)
    expect(ast).toEqual({
      type: 'RANGE_QUERY',
      field: 'date',
      value: '2024-01-01',
      comparison: '>'
    })
  })

  test('builds AST for bare terms', () => {
    const tokens = tokenize('workshop')
    const ast = buildAST(tokens)
    expect(ast).toEqual({
      type: 'BARE_TERM',
      value: 'workshop'
    })
  })

  test('throws on missing value after field:', () => {
    const tokens = tokenize('location:')
    expect(() => buildAST(tokens)).toThrow('Missing value after field at position 9')
  })
})
