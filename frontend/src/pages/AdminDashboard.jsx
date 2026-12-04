import React, { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useQuery } from 'react-query'
import { useAuth } from '../contexts/AuthContext'
import { adminAPI } from '../services/api'
import LoadingSpinner from '../components/LoadingSpinner'
import ErrorMessage from '../components/ErrorMessage'
import AdminNav from '../components/admin/AdminNav'
import EventManagement from '../components/admin/EventManagement'
import AnnouncementManagement from '../components/admin/AnnouncementManagement'
import SuggestionManagement from '../components/admin/SuggestionManagement'
import EventRequestManagement from '../components/admin/EventRequestManagement'

const AdminDashboard = () => {
  const { isAuthenticated } = useAuth()
  const [activeTab, setActiveTab] = useState('events')

  const {
    data: eventsData,
    isLoading: eventsLoading,
    error: eventsError
  } = useQuery('admin-events', () => adminAPI.getEvents(), { enabled: isAuthenticated })

  const {
    data: announcementsData,
    isLoading: announcementsLoading
  } = useQuery('admin-announcements', () => adminAPI.getAnnouncements(), { enabled: isAuthenticated })

  const {
    data: suggestionsData,
    isLoading: suggestionsLoading
  } = useQuery('admin-suggestions', () => adminAPI.getSuggestions(), { enabled: isAuthenticated })

  const {
    data: requestsData,
    isLoading: requestsLoading
  } = useQuery('admin-requests', () => adminAPI.getEventRequests(), { enabled: isAuthenticated })

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />
  }

  if (eventsLoading || announcementsLoading || suggestionsLoading || requestsLoading) {
    return <LoadingSpinner message="Dashboard yükleniyor..." />
  }

  if (eventsError) {
    return <ErrorMessage message="Dashboard verileri yüklenirken hata oluştu." />
  }

  const events = eventsData?.data?.events || []
  const announcements = announcementsData?.data?.announcements || []
  const suggestions = suggestionsData?.data?.suggestions || []
  const requests = requestsData?.data?.requests || []

  const stats = {
    totalEvents: events.length,
    activeEvents: events.filter(e => e.is_active).length,
    totalAnnouncements: announcements.length,
    totalSuggestions: suggestions.length,
    totalRequests: requests.length
  }

  const tabs = [
    { id: 'events', label: 'Etkinlikler', icon: 'fas fa-calendar-alt', count: stats.totalEvents },
    { id: 'announcements', label: 'Duyurular', icon: 'fas fa-bullhorn', count: stats.totalAnnouncements },
    { id: 'suggestions', label: 'Öneriler', icon: 'fas fa-lightbulb', count: stats.totalSuggestions },
    { id: 'requests', label: 'Talepler', icon: 'fas fa-inbox', count: stats.totalRequests }
  ]

  return (
    <div className="container admin-page">
      <AdminNav
        title="Admin Dashboard"
        meta={`Son Güncelleme: ${new Date().toLocaleString('tr-TR')}`}
      />

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats.totalEvents}</div>
          <div className="admin-stat-label">Toplam Etkinlik</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value admin-stat-value--success num">{stats.activeEvents}</div>
          <div className="admin-stat-label">Aktif Etkinlik</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats.totalSuggestions}</div>
          <div className="admin-stat-label">Öneri/Şikayet</div>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-value num">{stats.totalRequests}</div>
          <div className="admin-stat-label">Etkinlik Talebi</div>
        </div>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Yönetim sekmeleri">
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`admin-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <i className={tab.icon} aria-hidden="true" />
            <span>{tab.label}</span>
            <span className="admin-tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      <div>
        {activeTab === 'events' && <EventManagement events={events} />}
        {activeTab === 'announcements' && <AnnouncementManagement announcements={announcements} />}
        {activeTab === 'suggestions' && <SuggestionManagement suggestions={suggestions} />}
        {activeTab === 'requests' && <EventRequestManagement requests={requests} />}
      </div>
    </div>
  )
}

export default AdminDashboard
