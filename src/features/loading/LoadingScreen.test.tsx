import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingScreen } from './LoadingScreen'

describe('LoadingScreen', () => {
  it('announces the loading state', () => {
    const { getByRole } = render(<LoadingScreen />)

    expect(getByRole('status')).toHaveTextContent('loading....')
  })
})