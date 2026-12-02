import React from 'react'
import { useTranslation } from 'react-i18next'

const LanguageToggle = () => {
  const { i18n } = useTranslation()
  const isTurkish = i18n.language === 'tr'

  const toggle = () => {
    i18n.changeLanguage(isTurkish ? 'en' : 'tr')
  }

  return (
    <button
      onClick={toggle}
      className="lang-toggle-btn"
      title={isTurkish ? 'Switch to English' : "Türkçe'ye geç"}
      aria-label={isTurkish ? 'Switch to English' : "Türkçe'ye geç"}
    >
      {isTurkish ? 'EN' : 'TR'}
    </button>
  )
}

export default LanguageToggle
