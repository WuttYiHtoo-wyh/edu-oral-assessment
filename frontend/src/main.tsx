import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { MicProvider } from './lib/mic.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MicProvider>
      <App />
    </MicProvider>
  </StrictMode>,
)
