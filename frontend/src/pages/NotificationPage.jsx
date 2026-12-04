import React, { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import { adminAPI } from '../services/api'
import { AdminNotificationSkeleton } from '../components/Skeletons'
import AdminNav from '../components/admin/AdminNav'
import { useAuth } from '../contexts/AuthContext'

const NotificationPage = () => {
  const { isAuthenticated, loading: authLoading } = useAuth()
  const [stats, setStats] = useState(null)
  const [dataLoading, setDataLoading] = useState(true)
  const { register, handleSubmit, reset, formState: { errors } } = useForm()
  const [sending, setSending] = useState(false)

  const fetchData = async () => {
    try {
      const res = await adminAPI.getNotificationStats()
      setStats(res.data)
    } catch (error) {
      console.error(error)
      toast.error('İstatistikler yüklenemedi')
    } finally {
      setDataLoading(false)
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      fetchData()
    }
  }, [isAuthenticated])

  if (authLoading) return <AdminNotificationSkeleton />
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />

  const onSubmit = async (data) => {
    setSending(true)
    try {
      const res = await adminAPI.broadcastMessage({
        message: data.message,
        target_channel: data.target_channel
      })
      const { recipient_count, failed_count } = res.data
      if (recipient_count === 0) {
        toast.error('Mesaj kimseye gönderilmedi: hedef kitlede aktif abone yok.')
      } else if (failed_count > 0) {
        toast.success(`Mesaj ${recipient_count} aboneye gönderildi (${failed_count} başarısız).`)
      } else {
        toast.success(`Mesaj ${recipient_count} aboneye başarıyla gönderildi.`)
      }
      reset()
    } catch {
      toast.error('Mesaj gönderilemedi.')
    } finally {
      setSending(false)
    }
  }

  if (dataLoading) return <AdminNotificationSkeleton />

  return (
    <div className="container admin-page">
      <AdminNav title="Akıllı Bildirim Yönetimi" />

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats?.total_subscribers ?? 0}</div>
          <div className="admin-stat-label">Toplam Abone</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats?.telegram_count ?? 0}</div>
          <div className="admin-stat-label">Telegram</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats?.email_count ?? 0}</div>
          <div className="admin-stat-label">E-Posta</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value admin-stat-value--success num">{stats?.active_count ?? 0}</div>
          <div className="admin-stat-label">Aktif Kullanıcı</div>
        </div>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Broadcast Mesaj Gönder</h2>
        </div>
        <div className="admin-panel-body">
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-3" style={{ maxWidth: '320px' }}>
              <label htmlFor="target_channel" className="form-label-dark">Hedef Kitle</label>
              <select
                id="target_channel"
                className="form-field-dark"
                {...register('target_channel')}
              >
                <option value="all">Tüm Aboneler</option>
                <option value="telegram">Sadece Telegram</option>
                <option value="email">Sadece E-Posta</option>
              </select>
            </div>

            <div className="mb-4">
              <label htmlFor="broadcast_message" className="form-label-dark">Mesaj İçeriği</label>
              <textarea
                id="broadcast_message"
                className="form-field-dark"
                rows="4"
                placeholder="Duyurunuzu buraya yazın..."
                aria-invalid={errors.message ? 'true' : 'false'}
                {...register('message', {
                  required: 'Mesaj boş olamaz',
                  minLength: { value: 10, message: 'En az 10 karakter yazmalısınız' }
                })}
              />
              {errors.message && (
                <div className="field-error" role="alert">{errors.message.message}</div>
              )}
              <div className="text-muted fs-sm mt-2">
                Bu mesaj seçili kanaldaki tüm aktif kullanıcılara gönderilecektir.
              </div>
            </div>

            <button type="submit" className="btn btn--primary" disabled={sending}>
              {sending ? (
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
              ) : (
                <i className="fas fa-paper-plane" aria-hidden="true" />
              )}
              <span>Gönder</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  )
}

export default NotificationPage
