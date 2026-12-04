import React from 'react'
import { useMutation, useQueryClient } from 'react-query'
import { adminAPI } from '../../services/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { tr } from 'date-fns/locale'
import { getErrorMessage } from '../../utils/errorMessage'

const EventRequestManagement = ({ requests }) => {
  const queryClient = useQueryClient()

  const deleteMutation = useMutation(adminAPI.deleteEventRequest, {
    onSuccess: () => {
      queryClient.invalidateQueries('admin-requests')
      toast.success('Talep silindi.')
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Talep silinirken hata oluştu.'))
    }
  })

  const handleDelete = (requestId) => {
    if (window.confirm('Bu talebi silmek istediğinizden emin misiniz?')) {
      deleteMutation.mutate(requestId)
    }
  }

  const formatDate = (dateString) => {
    try {
      return format(new Date(dateString), 'dd MMMM yyyy, HH:mm', { locale: tr })
    } catch {
      return 'Geçersiz tarih'
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <h2 className="admin-panel-title">Etkinlik Talebi Yönetimi</h2>
        <span className="text-muted fs-sm num">Toplam {requests.length} talep</span>
      </div>

      <div className="admin-panel-body">
        {requests.length === 0 ? (
          <div className="admin-empty">
            <p className="mb-1"><strong>Henüz etkinlik talebi bulunmuyor</strong></p>
            <p className="fs-sm mb-0">Kullanıcılardan gelen etkinlik talepleri burada görünecek.</p>
          </div>
        ) : (
          <div className="admin-grid-2">
            {requests.map((request) => (
              <article key={request.id} className="admin-card">
                <div className="admin-card-head">
                  <span className="admin-badge admin-badge--accent">Etkinlik Talebi</span>
                  <span className="text-muted fs-sm num">
                    {formatDate(request.created_at)}
                  </span>
                </div>
                <div className="admin-card-body">
                  <h3 style={{ fontSize: 'var(--text-md)', marginBottom: 'var(--space-xs)' }}>
                    {request.event_title}
                  </h3>
                  {request.event_description && (
                    <p className="text-muted fs-sm mb-3">
                      {request.event_description}
                    </p>
                  )}
                  <div className="mb-2 fs-sm">
                    <strong>Etkinlik Linki:</strong>{' '}
                    <a
                      href={request.event_link}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {request.event_link}
                    </a>
                  </div>
                  {request.event_date && (
                    <div className="fs-sm num">
                      <strong>Tarih:</strong> {formatDate(request.event_date)}
                    </div>
                  )}
                </div>
                <div className="admin-card-foot">
                  <a
                    href={request.event_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-btn-sm"
                  >
                    <i className="fas fa-external-link-alt" aria-hidden="true" />
                    <span>Etkinliği Görüntüle</span>
                  </a>
                  <button
                    type="button"
                    className="admin-btn-sm admin-btn-sm--danger"
                    onClick={() => handleDelete(request.id)}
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

export default EventRequestManagement
