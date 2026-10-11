import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import App from './App.jsx'
import { AppProvider } from './context/AppProvider'
import { AuthProvider } from './context/AuthProvider'
import { CurrencyProvider } from './context/CurrencyProvider'
import ErrorBoundary from './components/common/ErrorBoundary'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <HelmetProvider>
        <BrowserRouter>
          <AppProvider>
            <AuthProvider>
              <CurrencyProvider>
                <App />
              </CurrencyProvider>
            </AuthProvider>
          </AppProvider>
        </BrowserRouter>
      </HelmetProvider>
    </ErrorBoundary>
  </StrictMode>,
)