import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { AuthProviderSelector } from './AuthProviderSelector'

vi.mock('./NewAuthProvider', () => ({
  NewAuthProvider: ({ children }) => <div data-testid="jwt-provider">{children}</div>,
}))

describe('AuthProviderSelector', () => {
  it('always uses the MongoDB/JWT auth provider', () => {
    const { getByTestId } = render(<AuthProviderSelector><span>child</span></AuthProviderSelector>)
    expect(getByTestId('jwt-provider').textContent).toBe('child')
  })
})
