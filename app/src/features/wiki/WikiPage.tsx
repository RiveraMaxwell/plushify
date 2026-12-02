import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Header } from '../layout/Header'
import { WIKI_JSON_URL, parseWiki, type WikiBlock, type WikiData } from './wiki'

/** One block, rendered the way the wiki editor's preview shows it. */
function BlockView({ block }: { block: WikiBlock }) {
  switch (block.type) {
    case 'text': return <p className="wiki-text" dangerouslySetInnerHTML={{ __html: block.text }} />
    case 'heading': return <h2 className="wiki-heading">{block.text}</h2>
    case 'note': return <aside className="wiki-note">{block.text}</aside>
    case 'steps': return <ol className="wiki-steps">{block.items.map((step, index) => <li key={index}><strong>{step.title}</strong><span>{step.text}</span></li>)}</ol>
    case 'list': return <ul className="wiki-list">{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    case 'image': return <figure className={`wiki-image wiki-image-${block.align}`} style={block.width ? { width: block.width } : undefined}><a href={block.src} target="_blank" rel="noopener noreferrer"><img src={block.src} alt={block.caption} /></a>{block.caption && <figcaption>{block.caption}</figcaption>}</figure>
    case 'links': return <div className="wiki-links">{block.links.map((link, index) => <a key={index} href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>)}</div>
    case 'divider': return <hr className="wiki-divider" />
  }
}

export function WikiPage() {
  const [data, setData] = useState<WikiData>()
  const [searchParams, setSearchParams] = useSearchParams()
  useEffect(() => {
    let cancelled = false
    fetch(WIKI_JSON_URL).then((response) => response.json()).then((json) => { if (!cancelled) setData(parseWiki(json)) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  const pages = data?.pages ?? []
  const active = pages.find((page) => page.id === searchParams.get('page')) ?? pages[0]
  // Pages group by consecutive `group`, so the sidebar mirrors the workspace rail order.
  const groups: Array<[string, typeof pages]> = []
  for (const page of pages) {
    const last = groups[groups.length - 1]
    if (last && last[0] === page.group) last[1].push(page)
    else groups.push([page.group, [page]])
  }
  const choose = (id: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('page', id)
    setSearchParams(next)
  }
  return <main className="app-shell"><Header backLabel="Back to dashboard" /><section className="workspace wiki-page"><div className="wiki-shell">
    <aside className="wiki-sidebar" aria-label="Wiki pages">
      <h2>{data?.title || 'Wiki'}</h2>
      {groups.map(([group, groupPages]) => <div className="wiki-nav-group" key={group || 'pages'}>
        {group && <h3>{group}</h3>}
        {groupPages.map((page) => <a key={page.id} className={page.id === active?.id ? 'active' : ''} href={`/wiki?page=${page.id}`} onClick={(event) => { event.preventDefault(); choose(page.id) }}>{page.title}</a>)}
      </div>)}
    </aside>
    {active && <div className="wiki-content">
      <h1>{active.title}</h1>
      {active.summary && <p className="wiki-summary">{active.summary}</p>}
      {active.blocks.map((block, index) => <BlockView block={block} key={index} />)}
    </div>}
  </div></section></main>
}
