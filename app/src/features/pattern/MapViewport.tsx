import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

interface MapViewportProps {
  className?: string
  title?: string
  hint?: string
  children: ReactNode
  legend?: ReactNode
  showControls?: boolean
}

const MIN_ZOOM = 0.65
const MAX_ZOOM = 10

export function MapViewport({ className = '', title, hint, children, legend, showControls = true }: MapViewportProps) {
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [hintVisible, setHintVisible] = useState(Boolean(hint))
  const drag = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | undefined>(undefined)
  const viewport = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setHintVisible(Boolean(hint))
    if (!hint) return
    const timeout = window.setTimeout(() => setHintVisible(false), 5000)
    return () => window.clearTimeout(timeout)
  }, [hint])

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const wheel = (event: globalThis.WheelEvent) => {
      event.preventDefault()
      setZoom((current) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current * (event.deltaY > 0 ? 0.9 : 1.1))))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  function changeZoom(next: number) {
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)))
  }

  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as Element
    if (target !== event.currentTarget && target.tagName.toLowerCase() !== 'svg') return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, offsetX: offset.x, offsetY: offset.y }
  }

  function pan(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    setOffset({ x: drag.current.offsetX + event.clientX - drag.current.x, y: drag.current.offsetY + event.clientY - drag.current.y })
  }

  function reset() {
    setZoom(1)
    setOffset({ x: 0, y: 0 })
  }

  return <section className={`pattern-workspace map-workspace ${className}`.trim()}>
    {title && <div className="pattern-toolbar">
      <span>{title}</span>
    </div>}
    {hint && hintVisible && <div className="map-hint">{hint} / drag empty space to move</div>}
    <div ref={viewport} className="map-viewport" onPointerDown={startPan} onPointerMove={pan} onPointerUp={() => { drag.current = undefined }} onPointerCancel={() => { drag.current = undefined }}>
      <div className="map-stage" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, left: `calc(50% + ${offset.x}px)`, top: `calc(50% + ${offset.y}px)` }}>{children}</div>
      {showControls && <div className="map-zoom" aria-label="Map zoom controls">
        <button type="button" aria-label="Zoom out" onClick={() => changeZoom(zoom / 1.2)}>&minus;</button>
        <button type="button" className="map-zoom-value" aria-label="Reset map view" onClick={reset}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Zoom in" onClick={() => changeZoom(zoom * 1.2)}>+</button>
      </div>}
    </div>
    {legend && <div className="pattern-legend">{legend}</div>}
  </section>
}