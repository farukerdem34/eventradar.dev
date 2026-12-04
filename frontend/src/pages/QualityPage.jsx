import React from 'react'
import { useQuery } from 'react-query'
import { adminAPI } from '../services/api'
import LoadingSpinner from '../components/LoadingSpinner'
import ErrorMessage from '../components/ErrorMessage'
import AdminNav from '../components/admin/AdminNav'

const QualityPage = () => {
  const { data, isLoading, error } = useQuery('source-quality', adminAPI.getDataQuality)

  if (isLoading) return <LoadingSpinner message="Kalite metrikleri yükleniyor..." />
  if (error) return <ErrorMessage message="Kalite metrikleri yüklenemedi." />

  const payload = data?.data || {}
  const sources = payload.sources || []

  return (
    <div className="container admin-page">
      <AdminNav title="Kaynak Kalitesi" />

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{payload.total_events || 0}</div>
          <div className="admin-stat-label">Toplam etkinlik</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value admin-stat-value--success num">{payload.active_events || 0}</div>
          <div className="admin-stat-label">Aktif etkinlik</div>
        </div>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Kaynak Bazlı Kalite Metrikleri</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Kaynak</th>
                <th>Başarı</th>
                <th>Tamlık</th>
                <th>Aktif / Toplam</th>
                <th>Eksikler</th>
                <th>Son durum</th>
              </tr>
            </thead>
            <tbody>
              {sources.map(source => (
                <tr key={source.key}>
                  <td><strong>{source.source}</strong></td>
                  <td className="num">
                    {source.success_rate_percent == null ? 'Veri yok' : `%${source.success_rate_percent}`}
                  </td>
                  <td className="num">%{source.completeness_percent}</td>
                  <td className="num">{source.active_events} / {source.total_events}</td>
                  <td>
                    <div className="admin-missing-list fs-sm">
                      <span>Tarih {source.missing_date}</span>
                      <span>Konum {source.missing_location}</span>
                      <span>Açıklama {source.missing_description}</span>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`admin-badge ${
                        source.last_status === 'success'
                          ? 'admin-badge--success'
                          : source.last_status === 'failed'
                            ? 'admin-badge--error'
                            : ''
                      }`}
                    >
                      {source.last_status || 'Henüz çalışmadı'}
                    </span>
                    {source.consecutive_failures > 0 && (
                      <div className="field-error mt-2">{source.consecutive_failures} ardışık hata</div>
                    )}
                    {source.last_error && (
                      <div className="text-muted fs-sm mt-2">{source.last_error}</div>
                    )}
                  </td>
                </tr>
              ))}
              {sources.length === 0 && (
                <tr>
                  <td colSpan="6" className="admin-empty">Henüz kaynak verisi bulunmuyor.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default QualityPage
