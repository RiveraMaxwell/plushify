import { useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Renders an imported backdrop scene. The caller owns the blob URL's lifetime (create it next to
 * the active scene, revoke it when the scene changes) — `useLoader` caches the parsed result by
 * URL, so revoking after the first parse costs nothing.
 */
export function SceneModel({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url)
  return <primitive object={scene} />
}
