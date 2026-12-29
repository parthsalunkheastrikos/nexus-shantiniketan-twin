import { lazy, StrictMode, Suspense } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import './index.css'
import { AuthGate } from './ui/AuthGate'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { Loading } from './ui/Loading'

const TwinApp = lazy(() => import('./TwinApp'))
const PAGES: Record<string, ReturnType<typeof lazy>> = {
  '/tenant': lazy(() => import('./pages/TenantPage')), '/staff': lazy(() => import('./pages/StaffPage')), '/advice': lazy(() => import('./pages/AdvicePage')), '/findcar': lazy(() => import('./pages/FindCarPage')), '/feedback': lazy(() => import('./pages/VisitorPage')),
}
const Page = PAGES[location.pathname.replace(/\/$/, '')] ?? TwinApp
const small = Page !== TwinApp

// The dev server may run this file again after an edit: keep one root per page.
const host = document.getElementById('root') as HTMLElement & { root?: Root }
host.root ??= createRoot(host)
host.root.render(
  <StrictMode>
    <ErrorBoundary>
      <AuthGate waiting={small ? null : <Loading />}>
        <Suspense fallback={small ? null : <Loading />}><Page /></Suspense>
      </AuthGate>
    </ErrorBoundary>
  </StrictMode>,
)
