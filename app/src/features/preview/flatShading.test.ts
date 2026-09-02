// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The 3D viewports must show the plush with no lit side and no dark side: every face reads as the
 * same flat fabric color regardless of which way it points or where the camera is. That holds only
 * while the plush surfaces stay on an unlit material with tone mapping and fog switched off.
 *
 * These viewports can't be rendered here (jsdom has no WebGL, which is why no test in this repo
 * mounts a <Canvas>), so this guards the material configuration at the source level instead.
 *
 * ponytail: source-text scan rather than a rendered-pixel assertion — the ceiling is that it only
 * checks these two files. Upgrade path is a real WebGL render + pixel compare of two opposite faces
 * once the suite can run a GL context (e.g. headless browser mode).
 */

/** Every plush-surface material is tagged by `vertexColors` (fabric/heatmap colors) or a plush `map=` overlay. */
const PLUSH_SURFACE = /vertexColors|map=\{(marking|direction)Texture\}/

function materialTags(path: string): { tag: string; attributes: string }[] {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  return [...source.matchAll(/<(mesh[A-Za-z]*Material)([^>]*?)\/>/g)].map((match) => ({ tag: match[1], attributes: match[2] }))
}

describe.each([
  ['editor viewport', '../../App.tsx'],
  ['thumbnail snapshot', './ModelSnapshot.tsx'],
])('%s plush shading', (_name, path) => {
  const plushMaterials = materialTags(path).filter(({ attributes }) => PLUSH_SURFACE.test(attributes))

  it('has plush surface materials to check', () => {
    expect(plushMaterials.length).toBeGreaterThan(0)
  })

  it('keeps every plush surface unlit so no side renders darker than another', () => {
    // A lit material (standard/physical/lambert/phong) shades by normal direction, which is exactly
    // the light/dark side this viewport must not have.
    expect(plushMaterials.map(({ tag }) => tag)).toEqual(plushMaterials.map(() => 'meshBasicMaterial'))
  })

  it('renders plush surfaces at their exact color, untouched by tone mapping', () => {
    plushMaterials.forEach(({ attributes }) => expect(attributes).toContain('toneMapped={false}'))
  })
})

describe('editor viewport scene fog', () => {
  it('exempts plush surfaces from the scene fog that would darken them at distance', () => {
    // The editor scene has <fog>, which tints even unlit materials by camera distance. The snapshot
    // canvas has no fog, so this applies to the editor viewport only.
    const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8')
    expect(source).toMatch(/<fog\b/)
    materialTags('../../App.tsx')
      .filter(({ attributes }) => PLUSH_SURFACE.test(attributes))
      .forEach(({ attributes }) => expect(attributes).toContain('fog={false}'))
  })
})
