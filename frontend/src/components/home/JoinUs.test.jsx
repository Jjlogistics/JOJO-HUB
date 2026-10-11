import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import JoinUs from './JoinUs'

describe('JoinUs newsletter placeholder', () => {
  it('keeps the entered address and says it was not saved', () => {
    render(<JoinUs />)
    const email = screen.getByRole('textbox', { name: /email address/i })

    fireEvent.change(email, { target: { value: 'customer@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /subscribe/i }))

    expect(email).toHaveValue('customer@example.com')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Newsletter signup is not connected yet. Your email was not saved.',
    )
  })
})
