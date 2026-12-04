import React, { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { adminAPI } from '../services/api'
import { AdminAnalyticsSkeleton } from '../components/Skeletons'
import AdminNav from '../components/admin/AdminNav'
import { useAuth } from '../contexts/AuthContext'

const AnalyticsPage = () => {
  const { isAuthenticated, loading: authLoading } = useAuth()
  const [stats, setStats] = useState(null)
  const [dataLoading, setDataLoading] = useState(true)

  const fetchData = async () => {
    try {
      const res = await adminAPI.getTrafficStats(30)
      setStats(res.data)
    } catch (error) {
      console.error(error)
      toast.error('Analiz verileri yüklenemedi')
    } finally {
      setDataLoading(false)
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      fetchData()
    }
  }, [isAuthenticated])

  if (authLoading) return <AdminAnalyticsSkeleton />
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />
  if (dataLoading) return <AdminAnalyticsSkeleton />

  return (
    <div className="container admin-page">
      <AdminNav title="Site Trafik Analizi" />

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <div className="admin-stat-value admin-stat-value--success num">{stats?.today_visitors ?? 0}</div>
          <div className="admin-stat-label">Bugünkü Ziyaretçi</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats?.total_visitors ?? 0}</div>
          <div className="admin-stat-label">Toplam Görüntülenme (Tüm Zamanlar)</div>
        </div>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">Son 30 Gün Ziyaretçi Grafiği</h2>
        </div>
        <div className="admin-panel-body" style={{ height: '380px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats?.daily_traffic}>
              <defs>
                <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-rule)" />
              <XAxis dataKey="date" stroke="var(--color-muted)" tick={{ fontSize: 12 }} />
              <YAxis stroke="var(--color-muted)" tick={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-paper-2)',
                  borderColor: 'var(--color-rule-2)',
                  borderRadius: 0,
                  color: 'var(--color-ink)'
                }}
                itemStyle={{ color: 'var(--color-accent)' }}
              />
              <Area type="monotone" dataKey="count" stroke="var(--color-accent)" strokeWidth={2} fillOpacity={1} fill="url(#colorCount)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2 className="admin-panel-title">En Çok Ziyaret Edilen Sayfalar</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Sayfa URL</th>
                <th className="text-end">Görüntülenme Sayısı</th>
              </tr>
            </thead>
            <tbody>
              {stats?.top_pages?.map((page, index) => (
                <tr key={index}>
                  <td>{page.path}</td>
                  <td className="text-end fw-bold num">{page.count}</td>
                </tr>
              ))}
              {stats?.top_pages?.length === 0 && (
                <tr>
                  <td colSpan="2" className="admin-empty">Henüz veri yok.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-panel" data-testid="ai-referrals">
        <div className="admin-panel-head">
          <div>
            <h2 className="admin-panel-title">Yapay Zekâ Yönlendirmeleri (son 30 gün)</h2>
            <p className="text-muted fs-sm mt-2 mb-0">
              ChatGPT, Claude, Perplexity, Gemini ve benzerlerinin gönderdiği sayfa görüntülemeleri (Referer ya da utm_source). Kaynak adresi saklanmaz, yalnızca etiket.
            </p>
          </div>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Kaynak</th>
                <th className="text-end">Görüntülenme</th>
              </tr>
            </thead>
            <tbody>
              {stats?.ai_referrals?.by_source?.map(row => (
                <tr key={row.source}>
                  <td>{row.source}</td>
                  <td className="text-end fw-bold num">{row.count}</td>
                </tr>
              ))}
              {!stats?.ai_referrals?.by_source?.length && (
                <tr>
                  <td colSpan="2" className="admin-empty">Henüz yönlendirme yok.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {stats?.ai_referrals?.top_pages?.length > 0 && (
          <div className="admin-panel-foot d-flex flex-wrap gap-3">
            <span>En çok gelen sayfalar:</span>
            {stats.ai_referrals.top_pages.map(page => (
              <span key={page.path}>
                <strong>{page.path}</strong> <span className="num">({page.count})</span>
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default AnalyticsPage
