import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { Box3, DoubleSide, MeshStandardMaterial, Vector3, type Mesh } from 'three'

export function HumanReference({ height, x }: { height: number; x: number }) {
  const unit = height / 1.8
  const gltf = useGLTF('/models/human.glb')
  
  const model = useMemo(() => {
    if (!gltf.scene) return null
    const clone = gltf.scene.clone()
    clone.traverse((node) => {
      if ('isMesh' in node && node.isMesh) {
        const mesh = node as Mesh
        mesh.material = new MeshStandardMaterial({
          color: '#8da39b',
          roughness: 0.78,
          side: DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        })
      }
    })
    const box = new Box3().setFromObject(clone)
    const size = box.getSize(new Vector3())
    const height = size.y || 1
    const scale = 1.8 / height
    clone.scale.multiplyScalar(scale)
    clone.position.set(0, -box.min.y * scale, 0)
    return clone
  }, [gltf])

  return <group position={[x, 0, 0]} scale={unit} raycast={() => null}>
    {model ? <primitive object={model} /> : (
      <>
        <mesh position={[0, 1.67, 0]}><meshStandardMaterial color="#8da39b" roughness={.9} /><sphereGeometry args={[.13, 18, 14]} /></mesh>
        <mesh position={[0, 1.25, 0]}><meshStandardMaterial color="#8da39b" roughness={.9} /><capsuleGeometry args={[.19, .55, 8, 16]} /></mesh>
        <mesh position={[-.28, 1.28, 0]} rotation={[0, 0, -.12]}><meshStandardMaterial color="#8da39b" roughness={.9} /><capsuleGeometry args={[.055, .55, 6, 12]} /></mesh>
        <mesh position={[.28, 1.28, 0]} rotation={[0, 0, .12]}><meshStandardMaterial color="#8da39b" roughness={.9} /><capsuleGeometry args={[.055, .55, 6, 12]} /></mesh>
        <mesh position={[-.105, .49, 0]}><meshStandardMaterial color="#8da39b" roughness={.9} /><capsuleGeometry args={[.075, .77, 6, 12]} /></mesh>
        <mesh position={[.105, .49, 0]}><meshStandardMaterial color="#8da39b" roughness={.9} /><capsuleGeometry args={[.075, .77, 6, 12]} /></mesh>
      </>
    )}
  </group>
}
