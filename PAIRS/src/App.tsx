import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useNavigate } from 'react-router-dom'
import { LandingPage } from './pages/landing/LandingPage'
import { ToastViewport } from './components/Toast'
import { Skeleton } from './components/ui'
import { registerSessionRouter } from './state/sessionLostRouter'

// The landing page is what a first visit loads, and it must not drag the app's
// heaviest dependency (CodeMirror, via SqlEditor) along with it. Everything
// behind "/app" is therefore split out; the landing itself stays eager.
const SetupPage = lazy(() => import('./pages/SetupPage').then((m) => ({ default: m.SetupPage })))
const RunLayout = lazy(() => import('./pages/RunLayout').then((m) => ({ default: m.RunLayout })))
const RunConfigPage = lazy(() =>
  import('./pages/RunConfigPage').then((m) => ({ default: m.RunConfigPage })),
)
const SqlGenerationPage = lazy(() =>
  import('./pages/SqlGenerationPage').then((m) => ({ default: m.SqlGenerationPage })),
)
const SqlReviewPage = lazy(() =>
  import('./pages/SqlReviewPage').then((m) => ({ default: m.SqlReviewPage })),
)
const QuestionsPage = lazy(() =>
  import('./pages/QuestionsPage').then((m) => ({ default: m.QuestionsPage })),
)
const ParaphrasePage = lazy(() =>
  import('./pages/ParaphrasePage').then((m) => ({ default: m.ParaphrasePage })),
)
const AgentConfigurationsPage = lazy(() =>
  import('./pages/agent-config/AgentConfigurationsPage').then((m) => ({
    default: m.AgentConfigurationsPage,
  })),
)

function SessionRouterBinding() {
  const navigate = useNavigate()
  useEffect(() => {
    registerSessionRouter(navigate)
  }, [navigate])
  return null
}

function RouteFallback() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pt-10 md:px-8">
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}

function Root() {
  return (
    <>
      <SessionRouterBinding />
      <ToastViewport />
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </>
  )
}

// A data router (rather than <BrowserRouter>) because the curation steps need
// useBlocker to stop a navigation that would throw away unsaved edits — that
// hook only exists on this flavour of router.
const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/app', element: <SetupPage /> },
      { path: '/agent-configurations', element: <AgentConfigurationsPage /> },
      {
        path: '/r/:runId',
        element: <RunLayout />,
        children: [
          { path: 'config', element: <RunConfigPage /> },
          { path: 'sql-generation', element: <SqlGenerationPage /> },
          { path: 'sql-review', element: <SqlReviewPage /> },
          { path: 'questions', element: <QuestionsPage /> },
          { path: 'paraphrase', element: <ParaphrasePage /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

function App() {
  return <RouterProvider router={router} />
}

export default App
