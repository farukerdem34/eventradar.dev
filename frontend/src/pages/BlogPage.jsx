import React from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from 'react-query'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'

import { BlogListSkeleton } from '../components/Skeletons'
import { publicAPI } from '../services/api'
import { setPageSEO, injectJsonLd } from '../utils/seo'
import { useDateLocale } from '../hooks/useDateLocale'

const BlogPage = () => {
  const { t, i18n } = useTranslation()
  const dateLocale = useDateLocale()

  React.useEffect(() => {
    setPageSEO({
      title: 'Haftalık Teknoloji Etkinlikleri | TechEventRadar',
      tabTitle: `${t('blog.title')} | TechEventRadar`,
      description: 'Her hafta öne çıkan hackathon, bootcamp, seminer ve teknoloji etkinliklerini keşfet.',
      path: '/blog',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.language])

  const { data, isLoading, error } = useQuery('blog-posts', publicAPI.getBlogPosts)
  const posts = data?.data?.posts || []

  React.useEffect(() => {
    const items = data?.data?.posts
    if (!items?.length) return
    return injectJsonLd('page-jsonld', {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: 'TechEventRadar Blog',
      description: 'Her hafta öne çıkan hackathon, bootcamp, seminer ve teknoloji etkinlikleri.',
      url: 'https://eventradar.dev/blog',
      blogPost: items.map(p => ({
        '@type': 'BlogPosting',
        headline: p.title,
        description: p.summary,
        url: `https://eventradar.dev/blog/${p.slug}`,
        datePublished: p.published_at,
      })),
    })
  }, [data])

  if (isLoading) return <BlogListSkeleton />

  return (
    <div className="container py-5" style={{ maxWidth: 900 }}>
      <h1 style={{ color: 'var(--color-ink)', fontWeight: 800 }}>{t('blog.title')}</h1>
      <p style={{ color: 'var(--color-ink-2)', marginBottom: '2rem' }}>
        {t('blog.subtitle')}
      </p>
      {error && <p style={{ color: 'var(--color-error)' }}>{t('blog.loadError')}</p>}
      {!error && posts.length === 0 && <p style={{ color: 'var(--color-muted)' }}>{t('blog.comingSoon')}</p>}
      <div style={{ display: 'grid', gap: '1rem' }}>
        {posts.map(post => (
          <Link
            key={post.id}
            to={`/blog/${post.slug}`}
            style={{ display: 'block', background: 'var(--color-paper-2)', border: '1px solid var(--color-rule)', borderRadius: 14, padding: '1.5rem', color: 'inherit', textDecoration: 'none' }}
          >
            <time style={{ color: 'var(--color-muted)', fontSize: '0.8rem' }}>
              {format(new Date(post.published_at), 'dd MMMM yyyy', { locale: dateLocale })}
            </time>
            <h2 style={{ fontSize: '1.25rem', margin: '0.5rem 0', color: 'var(--color-ink)' }}>
              {post.title}
            </h2>
            <p style={{ color: 'var(--color-ink-2)', margin: 0 }}>{post.summary}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}

export default BlogPage
