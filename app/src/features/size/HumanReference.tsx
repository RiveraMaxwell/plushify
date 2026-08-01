export function HumanReference({ height, x }: { height: number; x: number }) {
  const unit = height / 1.8
  const material = <meshStandardMaterial color="#8da39b" roughness={.9} />
  return <group position={[x, 0, 0]} scale={unit} raycast={() => null}>
    <mesh position={[0, 1.67, 0]}>{material}<sphereGeometry args={[.13, 18, 14]} /></mesh>
    <mesh position={[0, 1.25, 0]}>{material}<capsuleGeometry args={[.19, .55, 8, 16]} /></mesh>
    <mesh position={[-.28, 1.28, 0]} rotation={[0, 0, -.12]}>{material}<capsuleGeometry args={[.055, .55, 6, 12]} /></mesh>
    <mesh position={[.28, 1.28, 0]} rotation={[0, 0, .12]}>{material}<capsuleGeometry args={[.055, .55, 6, 12]} /></mesh>
    <mesh position={[-.105, .49, 0]}>{material}<capsuleGeometry args={[.075, .77, 6, 12]} /></mesh>
    <mesh position={[.105, .49, 0]}>{material}<capsuleGeometry args={[.075, .77, 6, 12]} /></mesh>
  </group>
}