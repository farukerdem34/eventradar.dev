import React from 'react'

const SearchError = ({ message }) => {
  if (!message) return null

  return (
    <div className="search-error" style={{
      color: 'var(--danger)',
      fontSize: '0.875rem',
      marginTop: '0.5rem',
      padding: '0.5rem 0.75rem',
      backgroundColor: 'rgba(239, 68, 68, 0.1)',
      borderRadius: '4px',
      border: '1px solid rgba(239, 68, 68, 0.2)'
    }}>
      <i className="fas fa-exclamation-triangle" style={{ marginRight: '0.5rem' }}></i>
      {message}
    </div>
  )
}

export default SearchError
