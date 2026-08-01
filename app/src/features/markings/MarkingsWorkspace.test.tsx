import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createProject } from '../../types/project'
import { MarkingsWorkspace } from './MarkingsWorkspace'

const project = createProject('Test model', {
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  uvs: [[0, 0], [1, 0], [0, 1]],
  faces: [{ uvs: [0, 1, 2], vertices: [0, 1, 2], pieceId: 0, seamMask: 5 }],
  originalSize: [1, 1, 1],
}, [{ id: 0, displayId: 1, name: 'Body', faceIds: [0], colorId: 'fabric-1', rotation: 0 }])

describe('MarkingsWorkspace', () => {
  it('renders dedicated seams over the UV face without adding edge paths', () => {
    const { container } = render(<MarkingsWorkspace model={project.sourceMesh!.model} pieces={project.pieceSet!.pieces} assets={project.decorationLayer!.assets} elements={project.decorationLayer!.elements} placing={false} onPlace={vi.fn()} onSelect={vi.fn()} onChange={vi.fn()} onRemove={vi.fn()} />)

    expect(container.querySelectorAll('.pattern-face')).toHaveLength(1)
    expect(container.querySelectorAll('.marking-seam')).toHaveLength(1)
    expect(container.querySelector('.marking-seam')?.getAttribute('d')?.match(/M/g)).toHaveLength(2)
  })
})