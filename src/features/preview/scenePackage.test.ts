import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { parseScenePackage, sceneMarkerDisplayName, validateScenePackage, type SceneConfig, type SceneMarker } from './scenePackage'

function packageZip(config: unknown, glb = new Uint8Array([1, 2, 3])) {
  return zipSync({
    'scene.json': strToU8(JSON.stringify(config)),
    'scene.glb': glb,
  })
}

const validConfig: SceneConfig = {
  format: 'riverify-scene',
  formatVersion: 3,
  name: 'Studio shelf',
  plush: { name: 'default.spot', position: [0, 0, 0.4], rotation: [0, 0, 0, 1] },
  customObjects: [{ name: 'Mushroom.custom', position: [1, 0, 0], rotation: [0, 0, 0, 1], baseScale: 1 }],
  plushPositions: [{ name: '1.spot', position: [-1, 0, 0.2], rotation: [0, 0, 0, 1] }],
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
    // Version 2 markers were named ".riverify:N" and kept out of the GLB, so its packages are not readable.
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, formatVersion: 2 }))))
      .toContainEqual(expect.stringMatching(/version 2/i))
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, formatVersion: 99 }))))
      .toContainEqual(expect.stringMatching(/version/i))
  })

  it('rejects a marker whose position or rotation is not a 3- or 4-tuple', () => {
    const pkg = parseScenePackage(packageZip({ ...validConfig, plush: { position: [0, 0], rotation: [0, 0, 0, 1] } }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/position/i))
  })

  it('rejects a custom object with no name', () => {
    const unnamed: Omit<SceneMarker, 'name'> = { position: [1, 0, 0], rotation: [0, 0, 0, 1], baseScale: 1 }
    const pkg = parseScenePackage(packageZip({ ...validConfig, customObjects: [unnamed] }))
    expect(validateScenePackage(pkg)).toContainEqual(expect.stringMatching(/name/i))
  })

  it('rejects a plush position with no name or a bad position', () => {
    const unnamed: Omit<SceneMarker, 'name'> = { position: [-1, 0, 0.2], rotation: [0, 0, 0, 1] }
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, plushPositions: [unnamed] }))))
      .toContainEqual(expect.stringMatching(/plush position.*name/i))
    expect(validateScenePackage(parseScenePackage(packageZip({ ...validConfig, plushPositions: [{ name: '1.spot', position: [0, 0], rotation: [0, 0, 0, 1] }] }))))
      .toContainEqual(expect.stringMatching(/plush position.*position/i))
  })
})

describe('sceneMarkerDisplayName', () => {
  it('drops the marker suffix the add-on names an object with', () => {
    expect(sceneMarkerDisplayName('Mushroom.custom')).toBe('Mushroom')
    expect(sceneMarkerDisplayName('1.spot')).toBe('1')
    expect(sceneMarkerDisplayName('default.spot')).toBe('default')
  })

  it('leaves a name Blender gave nothing to mark alone', () => {
    expect(sceneMarkerDisplayName('Floor')).toBe('Floor')
  })
})
