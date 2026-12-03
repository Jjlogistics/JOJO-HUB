import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { I18nextProvider } from 'react-i18next'
import App from './App.jsx'
import { AppProvider } from './context/AppProvider'
import { AuthProviderSelector } from './context/AuthProviderSelector'
import { CurrencyProvider } from './context/CurrencyProvider'
import { LanguageProvider } from './context/LanguageProvider'
import ErrorBoundary from './components/common/ErrorBoundary'
import i18n from './i18n'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <HelmetProvider>
        <BrowserRouter>
          <I18nextProvider i18n={i18n}>
            <LanguageProvider>
              <AuthProviderSelector>
                <CurrencyProvider>
                  <AppProvider>
                    <App />
                  </AppProvider>
                </CurrencyProvider>
              </AuthProviderSelector>
            </LanguageProvider>
          </I18nextProvider>
        </BrowserRouter>
      </HelmetProvider>
    </ErrorBoundary>
  </StrictMode>,
)