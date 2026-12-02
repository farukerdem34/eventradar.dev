/**
 * KQL Tokenizer
 * Breaks KQL query input into tokens for parsing
 */

export function tokenize(input) {
  const tokens = []
  let pos = 0
  const len = input.length

  while (pos < len) {
    // Skip whitespace
    while (pos < len && /\s/.test(input[pos])) pos++
    if (pos >= len) break

    const startPos = pos
    const char = input[pos]

    // Parentheses
    if (char === '(') {
      tokens.push({ type: 'LPAREN', value: '(', position: startPos })
      pos++
      continue
    }
    if (char === ')') {
      tokens.push({ type: 'RPAREN', value: ')', position: startPos })
      pos++
      continue
    }

    // Colon
    if (char === ':') {
      tokens.push({ type: 'COLON', value: ':', position: startPos })
      pos++
      continue
    }

    // Comparison operators
    if (char === '<' || char === '>') {
      if (pos + 1 < len && input[pos + 1] === '=') {
        tokens.push({ type: 'COMPARISON', value: char + '=', position: startPos })
        pos += 2
      } else {
        tokens.push({ type: 'COMPARISON', value: char, position: startPos })
        pos++
      }
      continue
    }

    // Quoted string
    if (char === '"') {
      pos++ // skip opening quote
      let value = ''
      while (pos < len && input[pos] !== '"') {
        if (input[pos] === '\\' && pos + 1 < len) {
          pos++ // skip backslash
          value += input[pos]
        } else {
          value += input[pos]
        }
        pos++
      }
      if (pos >= len) {
        throw new Error(`Unterminated quote at position ${startPos}`)
      }
      pos++ // skip closing quote
      tokens.push({ type: 'VALUE', value, position: startPos })
      continue
    }

    // Word (field name, value, or operator)
    if (/[a-zA-Z0-9_*.-]/.test(char)) {
      let value = ''
      while (pos < len && /[a-zA-Z0-9_*.-]/.test(input[pos])) {
        value += input[pos]
        pos++
      }

      // Check if it's a boolean operator
      const upper = value.toUpperCase()
      if (upper === 'AND' || upper === 'OR' || upper === 'NOT') {
        tokens.push({ type: 'OPERATOR', value: upper, position: startPos })
      } else {
        // Check if next non-whitespace is colon or comparison operator (field name)
        let lookahead = pos
        while (lookahead < len && /\s/.test(input[lookahead])) lookahead++

        if (lookahead < len && (input[lookahead] === ':' || input[lookahead] === '<' || input[lookahead] === '>')) {
          tokens.push({ type: 'FIELD', value, position: startPos })
        } else {
          tokens.push({ type: 'VALUE', value, position: startPos })
        }
      }
      continue
    }

    // Unknown character, skip
    pos++
  }

  return tokens
}
