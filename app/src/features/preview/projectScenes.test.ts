import { describe, expect, it } from 'vitest'
import type { ProjectScene } from '../../types/project'
import { activeProjectScene, addProjectScene, createProjectScene, isProjectScene, removeProjectScene, sceneIdFor, scenePackageBytes, scenePackageDataUrl } from './projectScenes'

const scene = (id: string): ProjectScene => ({ id, name: id, package: scenePackageDataUrl(new Uint8Array([1, 2, 3])), createdAt: '2026-01-01T00:00:00.000Z' })

describe('project scene packages', () => {
  it('round-trips package bytes through the stored data URL', () => {
    const bytes = new Uint8Array([0x50, 0x4b, 3, 4, 0, 250, 255])
    expect([...scenePackageBytes(scenePackageDataUrl(bytes))!]).toEqual([...bytes])
  })

  it('refuses a value that is not a package data URL', () => {
    expect(scenePackageBytes('data:image/png;base64,AAAA')).toBeNull()
    expect(scenePackageBytes('scene.zip')).toBeNull()
    // A row whose package is some other data URL cannot be resolved later, so it is not a scene.
    expect(isProjectScene({ id: 'a', name: 'a', createdAt: 'now', package: 'data:image/png;base64,AAAA' })).toBe(false)
    expect(isProjectScene({ id: 'a', name: 'a' })).toBe(false)
  })

  it('reads a package into a scene that passes its own guard', () => {
    const created = createProjectScene('Studio shelf', new Uint8Array([9, 9]))
    expect(created.name).toBe('Studio shelf')
    expect(created.id).toBeTruthy()
    expect(isProjectScene(created)).toBe(true)
  })
})

describe('the active project scene', () => {
  const scenes = [scene('a'), scene('b')]

  it('treats an explicit null pointer as none, and anything else as the first scene', () => {
    expect(activeProjectScene(scenes, null)).toBeNull()
    expect(activeProjectScene(scenes, 'b')?.id).toBe('b')
    // Missing pointer (an older project) and a stale one both open on a scene the project has.
    expect(activeProjectScene(scenes, undefined)?.id).toBe('a')
    expect(activeProjectScene(scenes, 'gone')?.id).toBe('a')
    expect(activeProjectScene([], 'gone')).toBeNull()
  })

  it('reports the pointer a document should carry, so a stale id never round-trips', () => {
    expect(sceneIdFor(scenes, 'b')).toBe('b')
    expect(sceneIdFor(scenes, null)).toBeNull()
    expect(sceneIdFor(scenes, 'gone')).toBe('a')
    expect(sceneIdFor([], undefined)).toBeNull()
  })

  it('shows an imported scene, then falls back to a scene that is left when it is deleted', () => {
    const imported = addProjectScene(scenes, scene('c'))
    expect(imported.sceneId).toBe('c')
    expect(imported.scenes.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
    expect(removeProjectScene(imported.scenes, imported.sceneId, 'c').sceneId).toBe('a')
    // Deleting a scene that is not the active one leaves the pointer alone.
    expect(removeProjectScene(scenes, 'a', 'b').sceneId).toBe('a')
    // Deleting the last scene leaves nothing to show.
    expect(removeProjectScene([scene('a')], 'a', 'a')).toEqual({ scenes: [], sceneId: null })
  })
})
