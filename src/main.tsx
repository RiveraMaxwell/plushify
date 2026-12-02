import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import pageLoadMessage from './console.txt?raw'

// Suppress three.js deprecation warnings and context lost messages
const originalConsoleWarn = console.warn
const originalConsoleError = console.error
const suppressedWarnings = [
  'THREE.Clock',
  'THREE.WebGLRenderer: Context Lost'
]

console.warn = (...args: any[]) => {
  const message = args[0]
  if (typeof message === 'string' && suppressedWarnings.some(warning => message.includes(warning))) {
    return
  }
  originalConsoleWarn.apply(console, args)
}

console.error = (...args: any[]) => {
  const message = args[0]
  if (typeof message === 'string' && suppressedWarnings.some(warning => message.includes(warning))) {
    return
  }
  originalConsoleError.apply(console, args)
}

console.log(pageLoadMessage.trimEnd())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter><App /></BrowserRouter>
  </StrictMode>,
)
