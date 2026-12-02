import React from 'react'

const AutocompleteDropdown = ({ suggestions, selectedIndex, onSelect, visible }) => {
  if (!visible || suggestions.length === 0) return null

  return (
    <div className="autocomplete-dropdown" style={{
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      marginTop: '4px',
      backgroundColor: 'var(--bg-primary)',
      border: '1px solid var(--border-color)',
      borderRadius: '8px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
      maxHeight: '240px',
      overflowY: 'auto',
      zIndex: 1000
    }}>
      {suggestions.map((suggestion, index) => (
        <div
          key={suggestion.value + index}
          onClick={() => onSelect(suggestion)}
          style={{
            padding: '0.625rem 0.875rem',
            cursor: 'pointer',
            backgroundColor: index === selectedIndex ? 'var(--bg-secondary)' : 'transparent',
            borderLeft: index === selectedIndex ? '3px solid var(--primary)' : '3px solid transparent',
            transition: 'background-color 0.15s ease',
            fontSize: '0.875rem',
            color: 'var(--text-primary)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--bg-secondary)'
          }}
          onMouseLeave={(e) => {
            if (index !== selectedIndex) {
              e.currentTarget.style.backgroundColor = 'transparent'
            }
          }}
        >
          <i className={`fas ${suggestion.type === 'field' ? 'fa-tag' : 'fa-bolt'}`}
             style={{ fontSize: '0.75rem', color: 'var(--text-muted)', width: '1rem' }} />
          <span style={{ fontWeight: suggestion.type === 'field' ? '500' : '400' }}>
            {suggestion.label}
          </span>
          <span style={{
            marginLeft: 'auto',
            fontSize: '0.7rem',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em'
          }}>
            {suggestion.type}
          </span>
        </div>
      ))}
    </div>
  )
}

export default AutocompleteDropdown
