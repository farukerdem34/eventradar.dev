import React from 'react'
import { useMutation, useQueryClient } from 'react-query'
import { adminAPI } from '../../services/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { tr } from 'date-fns/locale'
import { getErrorMessage } from '../../utils/errorMessage'

const SuggestionManagement = ({ suggestions }) => {
  const queryClient = useQueryClient()

  const deleteMutation = useMutation(adminAPI.deleteSuggestion, {
    onSuccess: () => {
      queryClient.invalidateQueries('admin-suggestions')
      toast.success('Öneri silindi.')
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Öneri silinirken hata oluştu.'))
    }
  })

  const handleDelete = (suggestionId) => {
    if (window.confirm('Bu öneriyi silmek istediğinizden emin misiniz?')) {
      deleteMutation.mutate(suggestionId)
    }
  }

  const formatDate = (dateString) => {
    try {
      return format(new Date(dateString), 'dd MMMM yyyy, HH:mm', { locale: tr })
    } catch {
      return 'Geçersiz tarih'
    }
  }

  const getTypeBadgeClass = (type) => {
    switch (type) {
      case 'öneri': return 'admin-badge--success'
      case 'şikayet': return 'admin-badge--error'
      case 'hata_bildirimi': return 'admin-badge--warning'
      default: return ''
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <h2 className="admin-panel-title">Öneri/Şikayet Yönetimi</h2>
        <span className="text-muted fs-sm num">Toplam {suggestions.length} öneri/şikayet</span>
      </div>

      <div className="admin-panel-body">
        {suggestions.length === 0 ? (
          <div className="admin-empty">
            <p className="mb-1"><strong>Henüz öneri/şikayet bulunmuyor</strong></p>
            <p className="fs-sm mb-0">Kullanıcılardan gelen öneri ve şikayetler burada görünecek.</p>
          </div>
        ) : (
          <div className="admin-grid-2">
            {suggestions.map((suggestion) => (
              <article key={suggestion.id} className="admin-card">
                <div className="admin-card-head">
                  <span className={`admin-badge ${getTypeBadgeClass(suggestion.suggestion_type)}`}>
                    {suggestion.suggestion_type}
                  </span>
                  <span className="text-muted fs-sm num">
                    {formatDate(suggestion.created_at)}
                  </span>
                </div>
                <div className="admin-card-body">
                  <h3 style={{ fontSize: 'var(--text-md)', marginBottom: 'var(--space-xs)' }}>
                    {suggestion.suggestion_title}
                  </h3>
                  <p className="text-muted fs-sm mb-0">
                    {suggestion.suggestion_text}
                  </p>
                </div>
                <div className="admin-card-foot">
                  <button
                    type="button"
                    className="admin-btn-sm admin-btn-sm--danger"
                    onClick={() => handleDelete(suggestion.id)}
                  >
                    <i className="fas fa-trash" aria-hidden="true" />
                    <span>Sil</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default SuggestionManagement
