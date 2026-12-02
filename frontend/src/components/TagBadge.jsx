import React from 'react'
import { useTranslation } from 'react-i18next'

export const TAG_STYLES = {
  hackathon: { labelKey: 'tags.hackathon' },
  seminer:   { labelKey: 'tags.seminer' },
  atolye:    { labelKey: 'tags.atolye' },
  konferans: { labelKey: 'tags.konferans' },
  bootcamp:  { labelKey: 'tags.bootcamp' },
  diger:     { labelKey: 'tags.diger' },
}

const TagBadge = ({ name, selected = false, clickable = false, onClick }) => {
  const { t } = useTranslation()
  const s = TAG_STYLES[name] || TAG_STYLES.diger

  const Element = clickable ? 'button' : 'span'

  return (
    <Element
      type={clickable ? 'button' : undefined}
      aria-pressed={clickable ? selected : undefined}
      onClick={clickable ? onClick : undefined}
      className={`tag-badge ${selected ? 'tag-badge--selected' : ''}`}
    >
      {t(s.labelKey)}
    </Element>
  )
}

export default TagBadge
