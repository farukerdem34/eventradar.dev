import React from 'react'
import { useForm } from 'react-hook-form'
import { useMutation } from 'react-query'
import { adminAPI } from '../../services/api'
import toast from 'react-hot-toast'
import { getErrorMessage } from '../../utils/errorMessage'

const EventForm = ({ event, onClose, onSuccess }) => {
  const isEditing = !!event
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: event ? {
      title: event.title,
      description: event.description || '',
      date: event.date?.slice(0, 16) || '',
      application_deadline: event.application_deadline?.slice(0, 16) || '',
      location: event.location || '',
      url: event.url,
      image_url: event.image_url || '',
      source: event.source,
      is_active: event.is_active
    } : { is_active: true }
  })

  const mutation = useMutation(
    (data) => isEditing ? adminAPI.updateEvent(event.id, data) : adminAPI.createEvent(data),
    {
      onSuccess: () => {
        toast.success(isEditing ? 'Etkinlik güncellendi.' : 'Etkinlik eklendi.')
        onSuccess()
      },
      onError: (error) => {
        toast.error(getErrorMessage(error, 'İşlem sırasında hata oluştu.'))
      }
    }
  )

  const onSubmit = (data) => {
    mutation.mutate({
      ...data,
      date: data.date || null,
      application_deadline: data.application_deadline || null
    })
  }

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="event-form-title">
      <div className="admin-modal admin-modal--lg">
        <div className="admin-modal-head">
          <h2 id="event-form-title" className="admin-panel-title">
            {isEditing ? 'Etkinlik Düzenle' : 'Yeni Etkinlik Ekle'}
          </h2>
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
          <form id="event-admin-form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="admin-form-grid mb-3">
              <div>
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
                <label htmlFor="source" className="form-label-dark">
                  Kaynak *
                </label>
                <input
                  type="text"
                  className="form-field-dark"
                  id="source"
                  aria-invalid={errors.source ? 'true' : 'false'}
                  {...register('source', { required: 'Kaynak gereklidir' })}
                />
                {errors.source && (
                  <div className="field-error" role="alert">{errors.source.message}</div>
                )}
              </div>
            </div>

            <div className="mb-3">
              <label htmlFor="description" className="form-label-dark">Açıklama</label>
              <textarea
                className="form-field-dark"
                id="description"
                rows="3"
                {...register('description')}
              />
            </div>

            <div className="admin-form-grid mb-3">
              <div>
                <label htmlFor="date" className="form-label-dark">Tarih</label>
                <input
                  type="datetime-local"
                  className="form-field-dark"
                  id="date"
                  {...register('date')}
                />
              </div>

              <div>
                <label htmlFor="location" className="form-label-dark">Konum</label>
                <input
                  type="text"
                  className="form-field-dark"
                  id="location"
                  {...register('location')}
                />
              </div>
            </div>

            <div className="admin-form-grid mb-3">
              <div>
                <label htmlFor="application_deadline" className="form-label-dark">Son Başvuru Tarihi</label>
                <input
                  type="datetime-local"
                  className="form-field-dark"
                  id="application_deadline"
                  {...register('application_deadline')}
                />
              </div>
            </div>

            <div className="mb-3">
              <label htmlFor="url" className="form-label-dark">
                URL *
              </label>
              <input
                type="url"
                className="form-field-dark"
                id="url"
                aria-invalid={errors.url ? 'true' : 'false'}
                {...register('url', {
                  required: 'URL gereklidir',
                  pattern: {
                    value: /^https?:\/\/.+/,
                    message: 'Geçerli bir URL giriniz'
                  }
                })}
              />
              {errors.url && (
                <div className="field-error" role="alert">{errors.url.message}</div>
              )}
            </div>

            <div className="mb-3">
              <label htmlFor="image_url" className="form-label-dark">Resim URL</label>
              <input
                type="url"
                className="form-field-dark"
                id="image_url"
                {...register('image_url')}
              />
            </div>

            <div>
              <label className="admin-check" htmlFor="is_active">
                <input
                  type="checkbox"
                  id="is_active"
                  {...register('is_active')}
                />
                <span>Etkinlik aktif</span>
              </label>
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
                <span>{isEditing ? 'Güncelleniyor...' : 'Ekleniyor...'}</span>
              </>
            ) : (
              isEditing ? 'Güncelle' : 'Ekle'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export default EventForm
