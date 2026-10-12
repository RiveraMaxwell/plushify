import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { parseScenePackage, validateScenePackage, type SceneConfig } from './scenePackage'

function packageZip(config: unknown, glb = new Uint8Array([1, 2, 3])) {
  return zipSync({
    'scene.json': strToU8(JSON.stringify(config)),
    'scene.glb': glb,
  })
}

const validConfig: SceneConfig = {
  format: 'plushify-scene',
  formatVersion: 1,
  name: 'Studio shelf',
  plush: { position: [0, 0, 0.4], rotation: [0, 0, 0, 1] },
  customObjects: [{ name: 'Mushroom', position: [1, 0, 0], rotation: [0, 0, 0, 1], baseScale: 1 }],
}

describe('parseScenePackage', () => {
  it('reads the config and the geometry bytes out of the zip', () => {
    const pkg = parseScenePackage(packageZip(validConfig))
    expect(pkg.config.name).toBe('Studio shelf')
    expect(pkg.geometry).toEqual(new Uint8Array([1, 2, 3]))
  })

  it('throws when the package has no scene.json', () => {
    expect(() => parseScenePackage(zipSync({ 'scene.glb': new Uint8Array([1]) }))).toThrow(/scene\.json/)
  })
})

describe('validateScenePackage', () => {
  it('accepts a well-formed package with one plush position', () => {
    expect(validateScenePackage(parseScenePackage(packageZip(validConfig)))).toEqual([])
  })

  it('accepts a package with no plush marker at all', () => {
    const withoutPlush = { ...validConfig, plush: undefined }
    expect(validateScenePackage(parseScenePackage(packageZip(withoutPlush)))).toEqual([])
  })

  it('rejects a package with more than one plush position', () => {
    // A hand edit cannot be allowed to smuggle a second plush position past Blender's rule.
    const pkg = parseScenePackage(packageZip({ ...validConfig, plush: [{ ...validConfig.plush }, { ...validConfig.plush }] }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/more than one plush position/i))
  })

  it('rejects an unknown format or version', () => {
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, format: 'something-else' }))))
      .toContainEqual(expect.stringMatching(/format/i))
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, formatVersion: 99 }))))
      .toContainEqual(expect.stringMatching(/version/i))
  })

  it('rejects a marker whose position or rotation is not a 3- or 4-tuple', () => {
    const pkg = parseScenePackage(packageZip({ ...validConfig, plush: { position: [0, 0], rotation: [0, 0, 0, 1] } }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/position/i))
  })

  it('rejects a custom object with no name', () => {
    const unnamed = { position: [1, 0, 0], rotation: [0, 0, 0, 1], baseScale: 1 } as Omit<typeof validConfig.customObjects[number], 'name'>
    const pkg = parseScenePackage(packageZip({ ...validConfig, customObjects: [unnamed] }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/name/i))
  })
})
