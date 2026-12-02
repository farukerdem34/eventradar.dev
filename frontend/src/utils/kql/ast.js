/**
 * KQL AST Builder
 * Converts tokens into an abstract syntax tree
 * Handles operator precedence: NOT > AND > OR
 */

export function buildAST(tokens) {
  let pos = 0

  function peek() {
    return tokens[pos] || null
  }

  function consume() {
    return tokens[pos++]
  }

  function parseExpression() {
    return parseOr()
  }

  function parseOr() {
    let left = parseAnd()

    while (peek() && peek().type === 'OPERATOR' && peek().value === 'OR') {
      consume() // consume OR
      const right = parseAnd()
      left = { type: 'OR', left, right }
    }

    return left
  }

  function parseAnd() {
    let left = parseNot()

    while (peek() && peek().type === 'OPERATOR' && peek().value === 'AND') {
      consume() // consume AND
      const right = parseNot()
      left = { type: 'AND', left, right }
    }

    return left
  }

  function parseNot() {
    if (peek() && peek().type === 'OPERATOR' && peek().value === 'NOT') {
      consume() // consume NOT
      const operand = parseNot()
      return { type: 'NOT', operand }
    }

    return parsePrimary()
  }

  function parsePrimary() {
    const token = peek()

    if (!token) {
      throw new Error('Unexpected end of input')
    }

    // Parenthesized expression
    if (token.type === 'LPAREN') {
      consume() // consume (
      const expr = parseExpression()
      if (!peek() || peek().type !== 'RPAREN') {
        throw new Error('Missing closing parenthesis')
      }
      consume() // consume )
      return expr
    }

    // Field query or range query
    if (token.type === 'FIELD') {
      const field = consume()
      const colonOrComp = consume()

      if (!colonOrComp) {
        throw new Error(`Missing value after field at position ${field.position + field.value.length}`)
      }

      // Range query
      if (colonOrComp.type === 'COMPARISON') {
        const value = consume()
        if (!value || (value.type !== 'VALUE' && value.type !== 'FIELD')) {
          throw new Error(`Missing value after comparison at position ${colonOrComp.position}`)
        }
        return {
          type: 'RANGE_QUERY',
          field: field.value,
          value: value.value,
          comparison: colonOrComp.value
        }
      }

      // Field query (colon)
      if (colonOrComp.type === 'COLON') {
        const value = consume()
        if (!value || (value.type !== 'VALUE' && value.type !== 'FIELD')) {
          throw new Error(`Missing value after field at position ${colonOrComp.position + 1}`)
        }
        return {
          type: 'FIELD_QUERY',
          field: field.value,
          value: value.value,
          operator: ':'
        }
      }

      throw new Error(`Expected : or comparison operator after field at position ${field.position}`)
    }

    // Bare term (value without field)
    if (token.type === 'VALUE') {
      const value = consume()
      return { type: 'BARE_TERM', value: value.value }
    }

    throw new Error(`Unexpected token ${token.type} at position ${token.position}`)
  }

  if (tokens.length === 0) {
    return null
  }

  return parseExpression()
}
