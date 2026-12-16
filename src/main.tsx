import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// The CMS is only downloaded when someone opens /cms.
const CmsApp = lazy(() => import('./cms/CmsApp.tsx'))
const isCms = window.location.pathname === '/cms' || window.location.pathname.startsWith('/cms/')
if (isCms) document.title = 'KIDSTube CMS'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isCms ? <Suspense fallback={null}><CmsApp /></Suspense> : <App />}
  </StrictMode>,
)
