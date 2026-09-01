import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentToolInspector } from './DocumentTool'

describe('DocumentToolInspector', () => {
  it('owns document rename and export interactions outside the root editor', () => {
    const onBeginRename = vi.fn(), onOpenExport = vi.fn()
    render(<DocumentToolInspector documentName="Fox" editingName={false} nameDraft="Fox" overview={<div>Statistics</div>} onNameDraftChange={vi.fn()} onBeginRename={onBeginRename} onSaveName={vi.fn()} onCancelRename={vi.fn()} onOpenExport={onOpenExport} />)
    fireEvent.click(screen.getByRole('button', { name: 'Fox' }))
    fireEvent.click(screen.getByRole('button', { name: /export project/i }))
    expect(onBeginRename).toHaveBeenCalledOnce()
    expect(onOpenExport).toHaveBeenCalledOnce()
    expect(screen.getByText('Statistics')).toBeInTheDocument()
  })
})