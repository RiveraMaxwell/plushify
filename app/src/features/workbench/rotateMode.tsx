import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Vec3 } from '../../types/project'
import { rotateFrameAxes } from '../preparation/importDraftLifecycle'
import { standRotationFromFrame } from '../preview/standRotation'

export interface RotateMode {
  rotateActive: boolean
  toggleRotate: () => void
  rotate: (axis: 'x' | 'y' | 'z') => void
  standRotation?: [number, number, number, number]
}

export const RotateContext = createContext<RotateMode | undefined>(undefined)

export function RotateProvider({ children, orientation, onOrientationChange }: { children: ReactNode; orientation?: { up: Vec3; front: Vec3 }; onOrientationChange?: (orientation: { up: Vec3; front: Vec3 }) => void }) {
  const [rotateActive, setRotateActive] = useState(false)
  const [previewUp, setPreviewUp] = useState<Vec3>(orientation?.up ?? [0, 1, 0])
  const [previewFront, setPreviewFront] = useState<Vec3>(orientation?.front ?? [0, 0, 1])
  useEffect(() => {
    setPreviewUp(orientation?.up ?? [0, 1, 0])
    setPreviewFront(orientation?.front ?? [0, 0, 1])
  }, [orientation?.front, orientation?.up])
  const toggleRotate = () => setRotateActive((active) => !active)
  const rotate = (axis: 'x' | 'y' | 'z') => {
    const { up, front } = rotateFrameAxes(previewUp, previewFront, axis)
    setPreviewUp(up)
    setPreviewFront(front)
    onOrientationChange?.({ up, front })
  }
  const standRotation = useMemo(() => {
    if (!rotateActive && previewUp[0] === 0 && previewUp[1] === 1 && previewUp[2] === 0 && previewFront[0] === 0 && previewFront[1] === 0 && previewFront[2] === 1) return undefined
    return standRotationFromFrame(previewUp, previewFront)
  }, [rotateActive, previewUp, previewFront])
  const value: RotateMode = { rotateActive, toggleRotate, rotate, standRotation }
  return <RotateContext.Provider value={value}>{children}</RotateContext.Provider>
}

export function useRotateMode() {
  return useContext(RotateContext)
}