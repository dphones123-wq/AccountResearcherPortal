import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ThemeProvider } from './context/ThemeContext'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'
import Root, { LOCAL_MODE } from './Root'

// GitHub Pages SPA routing fix
// When 404.html redirects here with ?path=..., restore the correct URL
// before React Router initialises so it sees the right path
const redirectPath = LOCAL_MODE ? null : new URLSearchParams(window.location.search).get('path');
if (redirectPath) {
  window.history.replaceState(
    null,
    '',
    '/AccountResearcherPortal' + decodeURIComponent(redirectPath)
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter basename="/AccountResearcherPortal">
        <ThemeProvider>
          <Suspense fallback={null}>
            <Root />
          </Suspense>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
