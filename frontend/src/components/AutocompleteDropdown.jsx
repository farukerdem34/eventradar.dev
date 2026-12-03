import React from 'react'

const AutocompleteDropdown = ({ suggestions, selectedIndex, onSelect, visible }) => {
  if (!visible || suggestions.length === 0) return null

  return (
    <div className="autocomplete-dropdown" style={{
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      marginTop: '8px',
      backgroundColor: '#ffffff',
      border: '1px solid #e5e7eb',
      borderRadius: '12px',
      boxShadow: '0 10px 40px rgba(0, 0, 0, 0.15), 0 2px 8px rgba(0, 0, 0, 0.08)',
      maxHeight: '280px',
      overflowY: 'auto',
      zIndex: 9999
    }}>
      {suggestions.map((suggestion, index) => (
        <div
          key={suggestion.value + index}
          onClick={() => onSelect(suggestion)}
          style={{
            padding: '0.75rem 1rem',
            cursor: 'pointer',
            backgroundColor: index === selectedIndex ? '#f3f4f6' : 'transparent',
            transition: 'background-color 0.1s ease',
            fontSize: '0.9rem',
            color: '#111827',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            borderBottom: index < suggestions.length - 1 ? '1px solid #f3f4f6' : 'none'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#f3f4f6'
          }}
          onMouseLeave={(e) => {
            if (index !== selectedIndex) {
              e.currentTarget.style.backgroundColor = 'transparent'
            }
          }}
        >
          <span style={{
            fontSize: '0.8rem',
            color: '#6b7280',
            width: '1.2rem',
            textAlign: 'center'
          }}>
            {suggestion.type === 'field' ? '🏷' : '⚡'}
          </span>
          <span style={{ fontWeight: suggestion.type === 'field' ? '600' : '400', fontFamily: 'monospace' }}>
            {suggestion.label}
          </span>
          <span style={{
            marginLeft: 'auto',
            fontSize: '0.65rem',
            color: '#9ca3af',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            fontWeight: 500
          }}>
            {suggestion.type}
          </span>
        </div>
      ))}
    </div>
  )
}

export default AutocompleteDropdown
