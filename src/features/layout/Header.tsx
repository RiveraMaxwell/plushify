import { Link } from 'react-router-dom'

export function Header({ hideActions = false, backLabel }: { hideActions?: boolean; backLabel?: string }) {
  return <header className="topbar"><Link className="brand" to="/"><span className="brand-mark">R</span><span>{backLabel ?? 'Riverify'}</span></Link>{!hideActions && <div style={{ display: 'flex', gap: '12px', marginLeft: 'auto' }}><button className="credits-link" style={{ marginLeft: 0 }} onClick={() => window.open('https://youtu.be/dQw4w9WgXcQ?si=J395bzKR4jDkYfbl', '_blank', 'noopener,noreferrer')}>Price</button><Link className="credits-link" style={{ marginLeft: 0 }} to="/credits">Credits</Link></div>}</header>
}