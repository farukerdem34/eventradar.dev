import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useAccessibility, PRESETS } from '../contexts/AccessibilityContext'
import '../styles/AccessibilityWidget.css'

export default function AccessibilityWidget() {
  const { t } = useTranslation()
  const { state, updateState, applyPreset, resetAll } = useAccessibility()
  const [isOpen, setIsOpen] = useState(false)
  const drawerRef = useRef(null)
  const buttonRef = useRef(null)
  const [portalContainer, setPortalContainer] = useState(null)

  useEffect(() => {
    const container = document.createElement('div')
    container.id = 'a11y-widget-portal'
    container.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;pointer-events:none;z-index:10000;'
    document.body.appendChild(container)
    setPortalContainer(container)
    return () => { container.remove() }
  }, [])

  useEffect(() => {
    if (isOpen && drawerRef.current) {
      const firstFocusable = drawerRef.current.querySelector('button, input, [tabindex]')
      firstFocusable?.focus()
    }
  }, [isOpen])

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [isOpen])

  const handleTabKey = (e) => {
    if (e.key !== 'Tab' || !isOpen || !drawerRef.current) return
    const focusable = drawerRef.current.querySelectorAll('button, input, [tabindex]')
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const widget = (
    <>
      <button
        ref={buttonRef}
        className="accessibility-button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={t('accessibility.buttonLabel')}
        aria-expanded={isOpen}
        style={{ pointerEvents: 'auto' }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 6c-1 0-2 .5-2.5 1.5L7 14h2l1.5-3 1.5 3v6h2v-6l1.5-3 1.5 3h2l-2.5-4.5C16 9.5 15 9 14 9h-2z"/>
        </svg>
      </button>

      {isOpen && (
        <div
          ref={drawerRef}
          className="accessibility-drawer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="accessibility-title"
          onKeyDown={handleTabKey}
          style={{ pointerEvents: 'auto' }}
        >
          <div className="drawer-header">
            <h2 id="accessibility-title">{t('accessibility.title')}</h2>
            <button
              className="close-button"
              onClick={() => setIsOpen(false)}
              aria-label={t('accessibility.close')}
            >
              ×
            </button>
          </div>

          <div className="drawer-content">
            <section className="setting-section">
              <h3>{t('accessibility.presets.heading')}</h3>
              <div className="preset-grid">
                {Object.keys(PRESETS).map(key => (
                  <button
                    key={key}
                    className={`preset-button ${state.activePreset === key ? 'active' : ''}`}
                    onClick={() => applyPreset(key)}
                  >
                    {key === 'low-vision' && t('accessibility.presets.lowVision')}
                    {key === 'dyslexia' && t('accessibility.presets.dyslexia')}
                    {key === 'focus' && t('accessibility.presets.focus')}
                    {key === 'motion-sensitive' && t('accessibility.presets.motionSensitive')}
                  </button>
                ))}
              </div>
            </section>

            <section className="setting-section">
              <h3>{t('accessibility.typography.heading')}</h3>

              <label className="setting-control">
                <span>{t('accessibility.typography.textSize')}: {state.textScale}%</span>
                <input
                  type="range"
                  min="100"
                  max="150"
                  step="10"
                  value={state.textScale}
                  onChange={(e) => updateState({ textScale: Number(e.target.value) })}
                />
              </label>

              <label className="setting-control">
                <span>{t('accessibility.typography.lineHeight')}: {state.lineHeight}</span>
                <input
                  type="range"
                  min="1.4"
                  max="2.0"
                  step="0.1"
                  value={state.lineHeight}
                  onChange={(e) => updateState({ lineHeight: Number(e.target.value) })}
                />
              </label>

              <label className="setting-control">
                <span>{t('accessibility.typography.letterSpacing')}: {state.textSpacing}</span>
                <input
                  type="range"
                  min="1.0"
                  max="1.5"
                  step="0.1"
                  value={state.textSpacing}
                  onChange={(e) => updateState({ textSpacing: Number(e.target.value) })}
                />
              </label>

              <label className="setting-toggle">
                <input
                  type="checkbox"
                  checked={state.dyslexiaFont}
                  onChange={(e) => updateState({ dyslexiaFont: e.target.checked })}
                />
                <span>{t('accessibility.typography.dyslexiaFont')}</span>
              </label>
            </section>

            <section className="setting-section">
              <h3>{t('accessibility.contrast.heading')}</h3>

              <div className="setting-control">
                <span>{t('accessibility.contrast.mode')}</span>
                <div className="button-group">
                  {['normal', 'invert', 'dark', 'light', 'high-contrast'].map(mode => (
                    <button
                      key={mode}
                      className={state.contrastMode === mode ? 'active' : ''}
                      onClick={() => updateState({ contrastMode: mode })}
                    >
                      {mode === 'normal' && t('accessibility.contrast.normal')}
                      {mode === 'invert' && t('accessibility.contrast.invert')}
                      {mode === 'dark' && t('accessibility.contrast.dark')}
                      {mode === 'light' && t('accessibility.contrast.light')}
                      {mode === 'high-contrast' && t('accessibility.contrast.highContrast')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-control">
                <span>{t('accessibility.contrast.saturation')}</span>
                <div className="button-group">
                  {['normal', 'low', 'grayscale'].map(level => (
                    <button
                      key={level}
                      className={state.saturation === level ? 'active' : ''}
                      onClick={() => updateState({ saturation: level })}
                    >
                      {level === 'normal' && t('accessibility.contrast.normal')}
                      {level === 'low' && t('accessibility.contrast.low')}
                      {level === 'grayscale' && t('accessibility.contrast.grayscale')}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="setting-section">
              <h3>{t('accessibility.highlights.heading')}</h3>

              <label className="setting-toggle">
                <input
                  type="checkbox"
                  checked={state.highlightHeadings}
                  onChange={(e) => updateState({ highlightHeadings: e.target.checked })}
                />
                <span>{t('accessibility.highlights.headings')}</span>
              </label>

              <label className="setting-toggle">
                <input
                  type="checkbox"
                  checked={state.highlightLinks}
                  onChange={(e) => updateState({ highlightLinks: e.target.checked })}
                />
                <span>{t('accessibility.highlights.links')}</span>
              </label>

              <label className="setting-toggle">
                <input
                  type="checkbox"
                  checked={state.highlightButtons}
                  onChange={(e) => updateState({ highlightButtons: e.target.checked })}
                />
                <span>{t('accessibility.highlights.buttons')}</span>
              </label>
            </section>

            <button className="reset-button" onClick={resetAll}>
              {t('accessibility.reset')}
            </button>
          </div>
        </div>
      )}
    </>
  )

  if (!portalContainer) return null
  return createPortal(widget, portalContainer)
}
