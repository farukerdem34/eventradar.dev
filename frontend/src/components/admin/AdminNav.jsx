import React from 'react'
import { Link, useLocation } from 'react-router-dom'

const ADMIN_LINKS = [
  { to: '/admin/dashboard', label: 'Yönetim', icon: 'fas fa-tachometer-alt' },
  { to: '/admin/scrapers', label: 'Scraper Merkezi', icon: 'fas fa-robot' },
  { to: '/admin/notifications', label: 'Bildirimler', icon: 'fas fa-bullhorn' },
  { to: '/admin/analytics', label: 'Trafik', icon: 'fas fa-chart-line' },
  { to: '/admin/quality', label: 'Kaynak Kalitesi', icon: 'fas fa-heartbeat' },
]

const AdminNav = ({ title, meta }) => {
  const location = useLocation()

  return (
    <header className="admin-header">
      <div>
        <h1 className="admin-header-title">{title}</h1>
        {meta && <div className="admin-header-meta">{meta}</div>}
      </div>
      <nav className="admin-subnav" aria-label="Admin bölümleri">
        {ADMIN_LINKS.map((item) => {
          const isActive = location.pathname === item.to
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`admin-subnav-link ${isActive ? 'active' : ''}`}
            >
              <i className={item.icon} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </header>
  )
}

export default AdminNav
