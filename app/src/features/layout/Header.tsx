import { Link } from 'react-router-dom'

/** Brand mark link. With `label` the page is not the dashboard, so the mark swaps to ← on hover/focus. */
export function BrandLink({ label }: { label?: string }) {
  const back = label !== undefined
  return <Link className={`brand${back ? ' brand-swap' : ''}`} to="/" aria-label={label}><span className="brand-mark"><img className="brand-logo" src="/brand-mark.svg" alt="" />{back && <span className="brand-back" aria-hidden="true">←</span>}</span><span>{label ?? 'Riverify'}</span></Link>
}

/** Topbar. `Price`/`Credits` are dashboard-only, and `backLabel` already means "this is not the dashboard" — so the
 *  actions hang off it instead of a `hideActions` flag each page had to remember to pass. */
export function Header({ backLabel }: { backLabel?: string }) {
  return <header className="topbar"><BrandLink label={backLabel} />{backLabel === undefined && <div style={{ display: 'flex', gap: '12px', marginLeft: 'auto' }}><button className="price-link" style={{ marginLeft: 0 }} onClick={() => window.open('https://youtu.be/dQw4w9WgXcQ?si=J395bzKR4jDkYfbl', '_blank', 'noopener,noreferrer')}>Price</button><Link className="credits-link" style={{ marginLeft: 0 }} to="/credits">Credits</Link></div>}</header>
}