import React, { useState } from 'react'
import { useMutation, useQueryClient } from 'react-query'
import { adminAPI } from '../../services/api'
import toast from 'react-hot-toast'
import EventForm from './EventForm'
import { format } from 'date-fns'
import { tr } from 'date-fns/locale'
import { getErrorMessage } from '../../utils/errorMessage'

const EventManagement = ({ events }) => {
  const queryClient = useQueryClient()
  const [editingEvent, setEditingEvent] = useState(null)
  const [showForm, setShowForm] = useState(false)

  const deleteMutation = useMutation(adminAPI.deleteEvent, {
    onSuccess: () => {
      queryClient.invalidateQueries('admin-events')
      toast.success('Etkinlik silindi.')
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Etkinlik silinirken hata oluştu.'))
    }
  })

  const handleDelete = (eventId) => {
    if (window.confirm('Bu etkinliği silmek istediğinizden emin misiniz?')) {
      deleteMutation.mutate(eventId)
    }
  }

  const handleEdit = (event) => {
    setEditingEvent(event)
    setShowForm(true)
  }

  const handleFormClose = () => {
    setShowForm(false)
    setEditingEvent(null)
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'Tarih belirtilmemiş'
    try {
      return format(new Date(dateString), 'dd MMMM yyyy, HH:mm', { locale: tr })
    } catch {
      return 'Geçersiz tarih'
    }
  }

  return (
    <div>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Etkinlik Yönetimi</h2>
          <button
            type="button"
            className="btn btn--primary"
            style={{ minHeight: '40px', padding: 'var(--space-xs) var(--space-md)' }}
            onClick={() => setShowForm(true)}
          >
            <i className="fas fa-plus" aria-hidden="true" />
            <span>Yeni Etkinlik</span>
          </button>
        </div>

        {events.length === 0 ? (
          <div className="admin-empty">
            <p className="mb-1"><strong>Henüz etkinlik bulunmuyor</strong></p>
            <p className="fs-sm mb-0">İlk etkinliği eklemek için yukarıdaki butona tıklayın.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Başlık</th>
                  <th>Tarih</th>
                  <th>Konum</th>
                  <th>Kaynak</th>
                  <th>Durum</th>
                  <th>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td>
                      <div>
                        <strong>{event.title}</strong>
                        {event.description && (
                          <div className="text-muted fs-sm">
                            {event.description.substring(0, 100)}…
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="num">{formatDate(event.date)}</td>
                    <td>{event.location || '-'}</td>
                    <td>
                      <span className="admin-badge">{event.source}</span>
                    </td>
                    <td>
                      <span className={`admin-badge ${event.is_active ? 'admin-badge--success' : 'admin-badge--error'}`}>
                        {event.is_active ? 'Açık' : 'Kapalı'}
                      </span>
                    </td>
                    <td>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="admin-btn-sm"
                          onClick={() => handleEdit(event)}
                          title="Düzenle"
                          aria-label={`Düzenle: ${event.title}`}
                        >
                          <i className="fas fa-edit" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="admin-btn-sm admin-btn-sm--danger"
                          onClick={() => handleDelete(event.id)}
                          title="Sil"
                          aria-label={`Sil: ${event.title}`}
                        >
                          <i className="fas fa-trash" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <EventForm
          event={editingEvent}
          onClose={handleFormClose}
          onSuccess={() => {
            queryClient.invalidateQueries('admin-events')
            handleFormClose()
          }}
        />
      )}
    </div>
  )
}

export default EventManagement
