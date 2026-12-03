import './styles/prototype.css'
import './styles/prototype-pages.css'
import './styles/collect.css'
import './styles/app.css'
import './styles/quick-draft.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App.tsx'
import { applyStoredPreferences } from './preferences.ts'

applyStoredPreferences()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
