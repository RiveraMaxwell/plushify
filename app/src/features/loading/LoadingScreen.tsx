import { useEffect, useState } from 'react'

const levels = [-200, -150, -50]

export function LoadingScreen() {
  const [level, setLevel] = useState(() => Math.floor(Math.random() * levels.length))
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => setLevel((current) => {
      const next = Math.floor(Math.random() * (levels.length - 1))
      return next >= current ? next + 1 : next
    }), 1000)
    return () => clearInterval(id)
  }, [])
  return <div className="loading-screen" role="status" aria-live="polite" aria-atomic="true" aria-label="Loading">
    <div className="water-loader">
      <div className="logo-r" aria-hidden="true">R</div>
      <div className="water" style={{ bottom: `${levels[level]}%` }} />
    </div>
  </div>
}