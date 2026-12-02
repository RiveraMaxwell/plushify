import { describe, expect, it } from 'vitest'
import { parseWiki } from './wiki'

describe('parseWiki', () => {
  it('keeps well-formed pages and blocks', () => {
    const data = parseWiki({
      title: 'Wiki',
      pages: [{ id: 'cutter', title: 'Cutter', group: 'Cut', summary: 's', blocks: [
        { type: 'text', text: 'hello' },
        { type: 'steps', items: [{ title: 't', text: 'b' }] },
        { type: 'divider' },
      ] }],
    })
    expect(data.pages).toHaveLength(1)
    expect(data.pages[0].blocks).toHaveLength(3)
    expect(data.pages[0].group).toBe('Cut')
  })

  it('drops blocks with no usable content and unknown types', () => {
    const data = parseWiki({ pages: [{ id: 'p', title: 'P', blocks: [
      { type: 'text', text: '' },
      { type: 'heading' },
      { type: 'mystery', text: 'x' },
      { type: 'list', items: ['a', '', 'b'] },
      { type: 'steps', items: [{}, { title: 'only title' }] },
      { type: 'image', src: '/wiki/a.png' },
      { type: 'image', src: 'https://evil.example/x.png' },
      { type: 'image' },
    ] }] })
    expect(data.pages[0].blocks.map((block) => block.type)).toEqual(['list', 'steps', 'image'])
  })

  it('never lets a non-http href or a non-wiki src reach a link or image', () => {
    const data = parseWiki({ pages: [{ id: 'p', title: 'P', blocks: [
      { type: 'links', links: [{ label: 'ok', href: 'https://example.com' }, { label: 'bad', href: 'javascript:alert(1)' }, { label: 'proto', href: '//example.com' }] },
      { type: 'image', src: '/wiki/ok.png', caption: 'c' },
      { type: 'image', src: 'javascript:alert(1)' },
      { type: 'image', src: '/other/ok.png' },
    ] }] })
    const [links, okImage] = data.pages[0].blocks
    expect(links).toEqual({ type: 'links', links: [{ label: 'ok', href: 'https://example.com' }] })
    expect(okImage).toEqual({ type: 'image', src: '/wiki/ok.png', caption: 'c', width: '', align: 'center' })
    expect(data.pages[0].blocks).toHaveLength(2)
  })

  it('drops pages without an id, title, or blocks, and dedupes ids', () => {
    const data = parseWiki({ pages: [
      { id: 'a', title: 'A', blocks: [{ type: 'text', text: 'x' }] },
      { id: 'a', title: 'A again', blocks: [{ type: 'text', text: 'y' }] },
      { id: '', title: 'no id', blocks: [{ type: 'text', text: 'x' }] },
      { title: 'no id field', blocks: [{ type: 'text', text: 'x' }] },
      { id: 'b', blocks: [{ type: 'text', text: 'x' }] },
      { id: 'c', title: 'C', blocks: [] },
      'nope',
    ] })
    expect(data.pages.map((page) => page.id)).toEqual(['a'])
    expect(data.pages[0].title).toBe('A')
  })

  it('survives a missing or broken file', () => {
    expect(parseWiki(undefined)).toEqual({ title: '', pages: [] })
    expect(parseWiki(null)).toEqual({ title: '', pages: [] })
    expect(parseWiki({})).toEqual({ title: '', pages: [] })
    expect(parseWiki('nope')).toEqual({ title: '', pages: [] })
  })

  it('normalises image width and alignment', () => {
    const data = parseWiki({ pages: [{ id: 'p', title: 'P', blocks: [
      { type: 'image', src: '/wiki/a.png', width: '320' },
      { type: 'image', src: '/wiki/b.png', width: '50%', align: 'left' },
      { type: 'image', src: '/wiki/c.png', width: 'wide', align: 'sideways' },
      { type: 'image', src: '/wiki/d.png', width: '0px' },
      { type: 'image', src: '/wiki/e.png', align: 'right' },
    ] }] })
    expect(data.pages[0].blocks).toEqual([
      { type: 'image', src: '/wiki/a.png', caption: '', width: '320px', align: 'center' },
      { type: 'image', src: '/wiki/b.png', caption: '', width: '50%', align: 'left' },
      { type: 'image', src: '/wiki/c.png', caption: '', width: '', align: 'center' },
      { type: 'image', src: '/wiki/d.png', caption: '', width: '', align: 'center' },
      { type: 'image', src: '/wiki/e.png', caption: '', width: '', align: 'right' },
    ])
  })
})
