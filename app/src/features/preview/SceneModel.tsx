import { useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { useEffect } from 'react'

/**
 * Renders an imported backdrop scene. The caller owns the blob URL's lifetime (create it next to
 * the active scene, revoke it when the scene changes) — `useLoader` caches the parsed result by
 * URL, so revoking after the first parse costs nothing.
 */
export function SceneModel({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url)
  return <primitive object={scene} />
}

/**
 * Scales the scene's marked props. Each marker's world position and rotation are already baked
 * into the GLB by Blender; only the size is the app's to set, so this writes scale and nothing else.
 */
export function SceneCustomScales({ url, customScales }: { url: string; customScales: Record<string, number> }) {
  const { scene } = useLoader(GLTFLoader, url)
  useEffect(() => {
    scene.traverse((node) => {
      const percent = customScales[node.name]
      if (percent === undefined || !('scale' in node)) return
      node.scale.setScalar(percent / 100)
    })
  }, [scene, customScales])
  return null
}
