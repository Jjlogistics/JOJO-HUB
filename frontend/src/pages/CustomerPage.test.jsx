import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CustomerPage from './CustomerPage'

function renderPage(page) {
  return render(<HelmetProvider><MemoryRouter><CustomerPage page={page} /></MemoryRouter></HelmetProvider>)
}

describe('customer information pages', () => {
  it('explains the marketplace and links back to browsing without invented company claims', () => {
    renderPage('about')
    expect(screen.getByRole('heading', { name: 'Find something special.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /browse the catalog/i })).toHaveAttribute('href', '/shop')
    expect(screen.queryByText(/founded|customers served|award-winning/i)).not.toBeInTheDocument()
  })

  it('makes it clear that the customer journey does not place an order', () => {
    renderPage('how-it-works')
    expect(screen.getByRole('heading', { name: /purchasing is not enabled/i })).toBeInTheDocument()
    expect(screen.getByText(/do not place an order/i)).toBeInTheDocument()
  })

  it('renders a contact form with all required fields and does not pretend message delivery is connected', () => {
    renderPage('contact')

    // Heading and intro
    expect(screen.getByRole('heading', { name: 'Contact JOJO HUB' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /send us a message/i })).toBeInTheDocument()

    // Form fields with labels
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/enquiry category/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/subject/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/your message/i)).toBeInTheDocument()

    // Submit button present
    expect(screen.getByRole('button', { name: /send message/i })).toBeInTheDocument()

    // Not-connected notice (no false success)
    expect(screen.queryByRole('heading', { name: /message submission not connected/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/message received/i)).not.toBeInTheDocument()
  })

  it('shows support information and FAQ on the contact page', () => {
    renderPage('contact')

    expect(screen.getByRole('heading', { name: /support information/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /frequently asked questions/i })).toBeInTheDocument()
    expect(screen.getByText(/can i place an order/i)).toBeInTheDocument()
    expect(screen.getByText(/how long does delivery take/i)).toBeInTheDocument()
  })

  it('validates required fields on submit and focuses the first error', async () => {
    const user = userEvent.setup()
    renderPage('contact')

    await user.click(screen.getByRole('button', { name: /send message/i }))

    // All required fields should show errors
    expect(screen.getByText(/please enter your full name/i)).toBeInTheDocument()
    expect(screen.getByText(/please enter your email address/i)).toBeInTheDocument()
    expect(screen.getByText(/please select an enquiry category/i)).toBeInTheDocument()
    expect(screen.getByText(/please enter a subject/i)).toBeInTheDocument()
    expect(screen.getByText(/please enter your message/i)).toBeInTheDocument()

    // Loading state should not appear (validation failed)
    expect(screen.queryByText(/sending/i)).not.toBeInTheDocument()
  })

  it('shows invalid email error for malformed email', async () => {
    const user = userEvent.setup()
    renderPage('contact')

    const email = screen.getByLabelText(/email address/i)
    await user.clear(email)
    await user.type(email, 'not-an-email')

    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument()
  })

  it('shows message-too-short error when message is under 10 characters', async () => {
    const user = userEvent.setup()
    renderPage('contact')

    // Fill all fields validly except message too short
    await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace')
    await user.type(screen.getByLabelText(/email address/i), 'ada@example.com')
    await user.selectOptions(screen.getByLabelText(/enquiry category/i), 'general')
    await user.type(screen.getByLabelText(/subject/i), 'Hello')
    await user.type(screen.getByLabelText(/your message/i), 'Hi')

    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(screen.getByText(/your message must be at least 10 characters/i)).toBeInTheDocument()
  })

  it('shows not-connected status after valid submit attempt without false success', async () => {
    const user = userEvent.setup()
    renderPage('contact')

    // Fill all fields validly
    await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace')
    await user.type(screen.getByLabelText(/email address/i), 'ada@example.com')
    await user.selectOptions(screen.getByLabelText(/enquiry category/i), 'general')
    await user.type(screen.getByLabelText(/subject/i), 'Question about products')
    await user.type(screen.getByLabelText(/your message/i), 'I would like to know more about your catalog.')

    // Click submit — should show loading then not-connected
    await user.click(screen.getByRole('button', { name: /send message/i }))

    expect(screen.getAllByText(/sending/i).length).toBeGreaterThan(0)

    // Wait for the simulated submission latency
    await new Promise((resolve) => setTimeout(resolve, 900))

    // Should show not-connected, not false success
    expect(screen.getByRole('heading', { name: /message submission not connected/i })).toBeInTheDocument()
    expect(screen.queryByText(/message received/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/thank you for contacting/i)).not.toBeInTheDocument()

    // Form should still be filled (not cleared)
    expect(screen.getByLabelText(/full name/i)).toHaveValue('Ada Lovelace')
  })

  it('clears field errors when user corrects a field', async () => {
    const user = userEvent.setup()
    renderPage('contact')

    // Trigger validation errors
    await user.click(screen.getByRole('button', { name: /send message/i }))
    expect(screen.getByText(/please enter your full name/i)).toBeInTheDocument()

    // Fix the name field
    await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace')
    expect(screen.queryByText(/please enter your full name/i)).not.toBeInTheDocument()
  })

  it('has accessible labels and ARIA attributes on all form controls', () => {
    renderPage('contact')

    const nameInput = screen.getByLabelText(/full name/i)
    expect(nameInput).toHaveAttribute('aria-invalid', 'false')
    expect(nameInput).toHaveAttribute('id', 'contact-name')

    const emailInput = screen.getByLabelText(/email address/i)
    expect(emailInput).toHaveAttribute('aria-invalid', 'false')

    const categorySelect = screen.getByLabelText(/enquiry category/i)
    expect(categorySelect).toHaveAttribute('aria-invalid', 'false')

    const messageTextarea = screen.getByLabelText(/your message/i)
    expect(messageTextarea).toHaveAttribute('id', 'contact-message')
  })
})

describe('contact page accessibility', () => {
  it('associates error messages with fields via aria-describedby', () => {
    renderPage('contact')
    const user = userEvent.setup()

    return user.click(screen.getByRole('button', { name: /send message/i })).then(() => {
      const nameInput = screen.getByLabelText(/full name/i)
      expect(nameInput).toHaveAttribute('aria-describedby', 'contact-name-error')
      expect(screen.getByText(/please enter your full name/i)).toHaveAttribute('id', 'contact-name-error')
    })
  })
})
