import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { StatusProvider } from './context/StatusContext'
import ErrorBoundary from './components/ErrorBoundary'
import { pagesRedirectTarget } from './lib/pages-redirect'
import './index.css'
import App from './App'

// GitHub Pages SPA routing fix
// When 404.html redirects here, restore the correct URL
// before React Router initialises so it sees the right path
const redirectPath = pagesRedirectTarget(window.location);
if (redirectPath) {
  window.history.replaceState(null, '', redirectPath);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter basename="/AccountResearcherPortal">
        <ThemeProvider>
          <StatusProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </StatusProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
