import React, { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { format } from 'date-fns'
import { tr } from 'date-fns/locale'
import { adminAPI } from '../services/api'
import LoadingSpinner from '../components/LoadingSpinner'
import AdminNav from '../components/admin/AdminNav'
import { useAuth } from '../contexts/AuthContext'
import useSources from '../hooks/useSources'

const ScraperControlPage = () => {
  const { isAuthenticated, loading: authLoading } = useAuth()
  const [statusData, setStatusData] = useState([])
  const [logs, setLogs] = useState([])
  const [dataLoading, setDataLoading] = useState(true)
  const [triggering, setTriggering] = useState(false)
  const { sources: catalogSources } = useSources()

  const fetchData = async () => {
    try {
      const [statusRes, logsRes] = await Promise.all([
        adminAPI.getScraperStatus(),
        adminAPI.getScraperlogs()
      ])
      setStatusData(statusRes.data)
      setLogs(logsRes.data)
    } catch (error) {
      console.error('Error fetching scraper data:', error)
      toast.error('Veriler yüklenirken hata oluştu')
    } finally {
      setDataLoading(false)
    }
  }

  useEffect(() => {
    if (!isAuthenticated) return undefined
    fetchData()
    const interval = setInterval(fetchData, 30000)
    return () => clearInterval(interval)
  }, [isAuthenticated])

  const handleTrigger = async (source) => {
    setTriggering(true)
    try {
      const res = await adminAPI.triggerScraper(source)
      if (res.data?.already_running) {
        toast.error(res.data.message)
      } else {
        toast.success(`${source} taraması başlatıldı. Arka planda çalışıyor.`)
        setTimeout(fetchData, 2000)
      }
    } catch {
      toast.error('Tetikleme başarısız')
    } finally {
      setTriggering(false)
    }
  }

  if (authLoading) return <LoadingSpinner />
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />
  if (dataLoading) return <LoadingSpinner />

  const getSourceStatus = (source) => {
    return statusData.find(s => s.source.toLowerCase() === source.toLowerCase())
  }

  const sources = [
    { label: 'All', key: 'All' },
    ...catalogSources.map(source => ({ label: source.name, key: source.key })),
  ]

  return (
    <div className="container admin-page">
      <AdminNav title="Scraper Kontrol Merkezi" />

      <div className="admin-grid-4">
        {sources.map(({ label, key }) => {
          const status = getSourceStatus(label)
          const isHealthy = status?.status === 'success'

          return (
            <div key={key} className="admin-card">
              <div className="admin-card-head">
                <h2 style={{ fontSize: 'var(--text-md)', margin: 0 }}>{label}</h2>
                <span
                  className={`admin-badge ${
                    !status ? '' : isHealthy ? 'admin-badge--success' : 'admin-badge--error'
                  }`}
                >
                  {!status ? 'Veri yok' : isHealthy ? 'Başarılı' : 'Hata'}
                </span>
              </div>
              <div className="admin-card-body">
                <p className="text-muted fs-sm mb-0">
                  Son Çalışma:{' '}
                  {status
                    ? format(new Date(status.created_at), 'dd MMM HH:mm', { locale: tr })
                    : 'Henüz Veri Yok'}
                </p>
              </div>
              <div className="admin-card-foot">
                <button
                  type="button"
                  className="admin-btn-sm w-100"
                  onClick={() => handleTrigger(key)}
                  disabled={triggering}
                >
                  {triggering ? (
                    <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                  ) : (
                    'Tetikle'
                  )}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Son İşlem Kayıtları</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Kaynak</th>
                <th>Durum</th>
                <th>Tarih</th>
                <th>Süre (sn)</th>
                <th>Mesaj</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id}>
                  <td>
                    <span className="admin-badge">{log.source}</span>
                  </td>
                  <td>
                    <span className={`admin-badge ${log.status === 'success' ? 'admin-badge--success' : 'admin-badge--error'}`}>
                      {log.status === 'success' ? 'Başarılı' : 'Hata'}
                    </span>
                  </td>
                  <td className="text-muted num">
                    {format(new Date(log.created_at), 'dd MMMM HH:mm', { locale: tr })}
                  </td>
                  <td className="text-muted num">
                    {log.duration_seconds.toFixed(2)}s
                  </td>
                  <td className="text-muted fs-sm" style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.error_message || '-'}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan="5" className="admin-empty">
                    Henüz kayıt bulunmuyor.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default ScraperControlPage
