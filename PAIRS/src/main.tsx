import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.tsx'
import { handleQueryError, registerQueryClient } from './state/sessionLostRouter'
import { initTheme } from './lib/theme'

initTheme()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      // Every pipeline step is its own route, so without this each trip along
      // the rail re-fetched the same lists from scratch. Nothing here changes
      // without this client doing it (or a job it is already polling), so a
      // short window of reuse is safe; queries that need to be exact — the
      // job poll, the export right before download — opt out explicitly.
      staleTime: 30_000,
    },
  },
  queryCache: new QueryCache({
    onError: handleQueryError,
  }),
  mutationCache: new MutationCache({
    onError: handleQueryError,
  }),
})

registerQueryClient(queryClient)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
