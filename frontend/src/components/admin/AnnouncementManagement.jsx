import React, { useState } from 'react'
import { useMutation, useQueryClient } from 'react-query'
import { adminAPI } from '../../services/api'
import toast from 'react-hot-toast'
import AnnouncementForm from './AnnouncementForm'
import { format } from 'date-fns'
import { tr } from 'date-fns/locale'
import { getErrorMessage } from '../../utils/errorMessage'

const AnnouncementManagement = ({ announcements }) => {
  const queryClient = useQueryClient()
  const [editingAnnouncement, setEditingAnnouncement] = useState(null)
  const [showForm, setShowForm] = useState(false)

  const deleteMutation = useMutation(adminAPI.deleteAnnouncement, {
    onSuccess: () => {
      queryClient.invalidateQueries('admin-announcements')
      toast.success('Duyuru silindi.')
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Duyuru silinirken hata oluştu.'))
    }
  })

  const handleDelete = (announcementId) => {
    if (window.confirm('Bu duyuruyu silmek istediğinizden emin misiniz?')) {
      deleteMutation.mutate(announcementId)
    }
  }

  const handleFormClose = () => {
    setShowForm(false)
    setEditingAnnouncement(null)
  }

  const formatDate = (dateString) => {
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
          <h2 className="admin-panel-title">Duyuru Yönetimi</h2>
          <button
            type="button"
            className="btn btn--primary"
            style={{ minHeight: '40px', padding: 'var(--space-xs) var(--space-md)' }}
            onClick={() => setShowForm(true)}
          >
            <i className="fas fa-plus" aria-hidden="true" />
            <span>Yeni Duyuru</span>
          </button>
        </div>

        {announcements.length === 0 ? (
          <div className="admin-empty">
            <p className="mb-1"><strong>Henüz duyuru bulunmuyor</strong></p>
            <p className="fs-sm mb-0">İlk duyuruyu eklemek için yukarıdaki butona tıklayın.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Başlık</th>
                  <th>Mesaj</th>
                  <th>Oluşturulma Tarihi</th>
                  <th>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map((announcement) => (
                  <tr key={announcement.id}>
                    <td>
                      <strong>{announcement.title}</strong>
                    </td>
                    <td>
                      <div className="text-muted">
                        {announcement.message.length > 100
                          ? `${announcement.message.substring(0, 100)}...`
                          : announcement.message
                        }
                      </div>
                    </td>
                    <td className="num">{formatDate(announcement.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-btn-sm admin-btn-sm--danger"
                        onClick={() => handleDelete(announcement.id)}
                        title="Sil"
                        aria-label={`Sil: ${announcement.title}`}
                      >
                        <i className="fas fa-trash" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <AnnouncementForm
          announcement={editingAnnouncement}
          onClose={handleFormClose}
          onSuccess={() => {
            queryClient.invalidateQueries('admin-announcements')
            handleFormClose()
          }}
        />
      )}
    </div>
  )
}

export default AnnouncementManagement
