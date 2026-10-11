import { render, screen } from '@testing-library/react'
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

  it('does not pretend that a contact form can deliver a message', () => {
    renderPage('contact')
    expect(screen.getByRole('heading', { name: /contact service is not connected/i })).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument()
  })

  it('shows only the confirmed special-delivery destinations and estimates', () => {
    renderPage('special-delivery')
    expect(screen.getAllByText(/same day \/ next day/i)).toHaveLength(3)
    expect(screen.getByText(/2–4 days/i)).toBeInTheDocument()
    expect(screen.getAllByText(/USA and Canada/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/not a guaranteed delivery date/i)).toBeInTheDocument()
    expect(screen.getByText(/does not query a live delivery provider/i)).toBeInTheDocument()
  })

  it('identifies the terms as unreviewed and lists unresolved operating rules', () => {
    renderPage('terms')
    expect(screen.getByRole('heading', { name: 'Terms & Conditions' })).toBeInTheDocument()
    expect(screen.getByText(/not a legally reviewed/i)).toBeInTheDocument()
    expect(screen.getByText(/refund rules/i)).toBeInTheDocument()
  })
})
