import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { MicProvider } from './lib/mic.tsx'
import { EducatorApp } from './educator/EducatorApp.tsx'

// /educator opens the Educator area (plan.md D28); everything else is the learner app.
const isEducator = window.location.pathname.startsWith('/educator')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isEducator ? (
      <EducatorApp />
    ) : (
      <MicProvider>
        <App />
      </MicProvider>
    )}
  </StrictMode>,
)
