import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import './styles.css'
import { initTheme } from './theme'
import { queryClient } from './data/client'
import { SelectedDateProvider } from './selectedDate'

initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <SelectedDateProvider>
          <App />
        </SelectedDateProvider>
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>,
)
