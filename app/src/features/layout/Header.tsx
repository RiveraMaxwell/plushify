import { Link } from 'react-router-dom'

export function Header() {
  return <header className="topbar"><Link className="brand" to="/"><span className="brand-mark">S</span><span>Stitchform</span></Link><span className="phase-label">Browser pattern studio</span></header>
}