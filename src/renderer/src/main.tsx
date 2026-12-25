import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { QuickCaptureApp } from './components/QuickCaptureApp'
import { DesktopPetApp } from './components/DesktopPetApp'
import { PetBubbleApp } from './components/PetBubbleApp'

const hash = window.location.hash

function renderRoot() {
  if (hash === '#quick-capture') return <QuickCaptureApp />
  if (hash === '#pet') return <DesktopPetApp />
  if (hash === '#pet-bubble') return <PetBubbleApp />
  return <App />
}

createRoot(document.getElementById('root')!).render(<StrictMode>{renderRoot()}</StrictMode>)
