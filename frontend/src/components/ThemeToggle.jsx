import React from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';

const ThemeToggle = () => {
    const { theme, toggleTheme } = useTheme();
    const { t } = useTranslation();
    const label = theme === 'dark' ? t('themeToggle.toLightMode') : t('themeToggle.toDarkMode');

    return (
        <button
            onClick={toggleTheme}
            className="theme-toggle-btn"
            title={label}
            aria-label={label}
        >
            {theme === 'dark' ? (
                <i className="fas fa-sun fa-lg" aria-hidden="true" />
            ) : (
                <i className="fas fa-moon fa-lg" aria-hidden="true" />
            )}
        </button>
    );
};

export default ThemeToggle;
