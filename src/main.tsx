import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, createBrowserRouter, RouterProvider } from 'react-router-dom'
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

const basename = '/AccountResearcherPortal'
const localRouter = LOCAL_MODE ? createBrowserRouter([{ path: '*', element: <Root /> }], { basename }) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <Suspense fallback={null}>
          {localRouter ? <RouterProvider router={localRouter} /> : <BrowserRouter basename={basename}><Root /></BrowserRouter>}
        </Suspense>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
)
