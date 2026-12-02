import { describe, expect, it } from 'vitest'
import { FrontSide } from 'three'
import { createFurMaterial, patchFurShader } from './furMaterial'

// The real meshbasic shader is validated against three's build in the clone; here we only guard the
// injection contract: the anchors must be present and the per-vertex attributes must land in the
// vertex stage, the noise cut in the fragment stage. A stub stands in for the compiled program.
const stub = () => ({
  vertexShader: '#include <common>\nvoid main(){\n#include <begin_vertex>\n}',
  fragmentShader: '#include <common>\nvoid main(){\n#include <color_fragment>\n}',
})

describe('patchFurShader', () => {
  it('injects the shell attributes into the vertex stage and the noise cut into the fragment stage', () => {
    const shader = stub()
    patchFurShader(shader)
    expect(shader.vertexShader).toContain('attribute float aShell;')
    expect(shader.vertexShader).toContain('attribute vec4 aComb;')
    expect(shader.vertexShader).toContain('transformed = position +')
    expect(shader.fragmentShader).toContain('uniform sampler2D uNoiseTex;')
    expect(shader.fragmentShader).toContain('if (furCut > 0.5) discard;')
    // Strand noise is sampled from object-space position (triplanar), not the per-piece UV, so strand
    // size is constant across pieces. The vertex stage must export the object position + normal and the
    // fragment stage must feed them to the noise lookup; the old UV varying must be gone.
    expect(shader.vertexShader).toContain('vObjPos = position;')
    expect(shader.vertexShader).toContain('vObjNrm = furNrm;')
    expect(shader.fragmentShader).toContain('texture2D(uNoiseTex, vObjPos')
    expect(shader.vertexShader).not.toContain('vFurUv')
    expect(shader.fragmentShader).not.toContain('vFurUv')
    // Two-tone pile (rec #6): a subtle tip-vs-root hue tint replaces the clone's spatial pattern,
    // derived from the fabric colour so per-fabric authoring survives. The uniform and the tint line
    // must both land in the fragment stage.
    expect(shader.fragmentShader).toContain('uniform float uTwoTone;')
    expect(shader.fragmentShader).toContain('diffuseColor.rgb *= mix(vec3(1.0), furTint, uTwoTone);')
  })

  it('fails loudly when three drops an injection anchor', () => {
    const shader = stub()
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '')
    expect(() => patchFurShader(shader)).toThrow(/begin_vertex/)
  })
})

// Self-occlusion guard: the coat must be opaque, depth-writing alpha-TESTED geometry so the near
// shells hide the far ones. Blended transparency with depthWrite off let the pile see through itself.
describe('createFurMaterial', () => {
  it('draws the coat as opaque, depth-writing front faces', () => {
    const material = createFurMaterial({} as never)
    expect(material.transparent).toBe(false)
    expect(material.depthWrite).toBe(true)
    expect(material.side).toBe(FrontSide)
  })

  it('keeps strands opaque (no fade-to-transparent) while still discarding the gaps', () => {
    const material = createFurMaterial({} as never)
    const shader = { uniforms: {}, ...stub() }
    material.onBeforeCompile(shader as never, {} as never)
    expect(shader.fragmentShader).toContain('if (furCut > 0.5) discard;')
    expect(shader.fragmentShader).not.toContain('diffuseColor.a *=')
  })
})
