import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

function BrokenComponent() {
  throw new Error('Test render failure')
}

describe('ErrorBoundary', () => {
  it('renders children when nothing crashes', () => {
    render(
      <ErrorBoundary>
        <p>Healthy content</p>
      </ErrorBoundary>,
    )

    expect(screen.getByText('Healthy content')).toBeInTheDocument()
  })

  it('shows an accessible fallback when a child crashes', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>,
    )

    expect(
      screen.getByRole('heading', { name: /something went wrong/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument()

    consoleError.mockRestore()
  })

  it('recovers when the retry button is clicked', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    let shouldCrash = true
    function FlakyComponent() {
      if (shouldCrash) throw new Error('Test render failure')
      return <p>Recovered content</p>
    }

    render(
      <ErrorBoundary>
        <FlakyComponent />
      </ErrorBoundary>,
    )

    expect(
      screen.getByRole('heading', { name: /something went wrong/i }),
    ).toBeInTheDocument()

    shouldCrash = false
    await screen
      .getByRole('button', { name: 'Try again' })
      .click()

    expect(screen.getByText('Recovered content')).toBeInTheDocument()

    consoleError.mockRestore()
  })
})
