import React from 'react'

const AutocompleteDropdown = ({ suggestions, selectedIndex, onSelect, visible }) => {
  if (!visible || suggestions.length === 0) return null

  return (
    <div className="autocomplete-dropdown">
      {suggestions.map((suggestion, index) => (
        <div
          key={suggestion.value + index}
          className={`autocomplete-item ${index === selectedIndex ? 'selected' : ''}`}
          onClick={() => onSelect(suggestion)}
        >
          <span className="autocomplete-icon" aria-hidden="true">
            {suggestion.type === 'field' ? 'F' : 'V'}
          </span>
          <span className={`autocomplete-label ${suggestion.type === 'field' ? 'field' : 'value'}`}>
            {suggestion.label}
          </span>
          <span className="autocomplete-type">
            {suggestion.type}
          </span>
        </div>
      ))}
    </div>
  )
}

export default AutocompleteDropdown
