import React from 'react'
import { useForm } from 'react-hook-form'
import { useMutation } from 'react-query'
import { adminAPI } from '../../services/api'
import toast from 'react-hot-toast'
import { getErrorMessage } from '../../utils/errorMessage'

const AnnouncementForm = ({ announcement, onClose, onSuccess }) => {
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: announcement ? {
      title: announcement.title,
      message: announcement.message
    } : {}
  })

  const mutation = useMutation(adminAPI.createAnnouncement, {
    onSuccess: () => {
      toast.success('Duyuru eklendi.')
      onSuccess()
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'İşlem sırasında hata oluştu.'))
    }
  })

  const onSubmit = (data) => {
    mutation.mutate(data)
  }

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="announcement-form-title">
      <div className="admin-modal">
        <div className="admin-modal-head">
          <h2 id="announcement-form-title" className="admin-panel-title">Yeni Duyuru Ekle</h2>
          <button
            type="button"
            className="admin-btn-sm"
            onClick={onClose}
            aria-label="Kapat"
          >
            <i className="fas fa-times" aria-hidden="true" />
          </button>
        </div>

        <div className="admin-modal-body">
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-3">
              <label htmlFor="title" className="form-label-dark">
                Başlık *
              </label>
              <input
                type="text"
                className="form-field-dark"
                id="title"
                aria-invalid={errors.title ? 'true' : 'false'}
                {...register('title', { required: 'Başlık gereklidir' })}
              />
              {errors.title && (
                <div className="field-error" role="alert">{errors.title.message}</div>
              )}
            </div>

            <div>
              <label htmlFor="message" className="form-label-dark">
                Mesaj *
              </label>
              <textarea
                className="form-field-dark"
                id="message"
                rows="4"
                aria-invalid={errors.message ? 'true' : 'false'}
                {...register('message', { required: 'Mesaj gereklidir' })}
              />
              {errors.message && (
                <div className="field-error" role="alert">{errors.message.message}</div>
              )}
            </div>
          </form>
        </div>

        <div className="admin-modal-foot">
          <button
            type="button"
            className="btn btn--secondary"
            style={{ minHeight: '40px', padding: 'var(--space-xs) var(--space-md)' }}
            onClick={onClose}
          >
            İptal
          </button>
          <button
            type="button"
            className="btn btn--primary"
            style={{ minHeight: '40px', padding: 'var(--space-xs) var(--space-md)' }}
            onClick={handleSubmit(onSubmit)}
            disabled={mutation.isLoading}
          >
            {mutation.isLoading ? (
              <>
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                <span>Ekleniyor…</span>
              </>
            ) : (
              'Ekle'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export default AnnouncementForm
