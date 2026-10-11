import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import AccountEmptyPage from './AccountEmptyPage'
import AccountSettings from './AccountSettings'
import { CurrencyContext } from '../context/currencyContext'

describe('account empty states', () => {
  it.each([
    ['orders', /does not currently create persistent orders/i],
    ['reviews', /verified-purchase checks are not implemented/i],
  ])('shows no fabricated %s data', (page, limitation) => {
    render(<HelmetProvider><MemoryRouter><AccountEmptyPage page={page} /></MemoryRouter></HelmetProvider>)
    expect(screen.getByRole('heading', { name: page === 'orders' ? /order history is not available/i : /reviews are not available/i })).toBeInTheDocument()
    expect(screen.getByText(limitation)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('account currency settings', () => {
  it('keeps NGN, USD and EUR selectable without claiming rates exist', async () => {
    const setCurrency = vi.fn()
    const user = userEvent.setup()
    render(<HelmetProvider><MemoryRouter><CurrencyContext.Provider value={{ currency: 'NGN', setCurrency, rateStatus: { available: false } }}><AccountSettings /></CurrencyContext.Provider></MemoryRouter></HelmetProvider>)
    const select = screen.getByRole('combobox', { name: /display currency/i })
    expect(select).toHaveDisplayValue(/NGN/)
    expect(screen.getByRole('option', { name: /USD/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /EUR/ })).toBeInTheDocument()
    expect(screen.getByText(/no verified exchange rates are configured/i)).toBeInTheDocument()
    await user.selectOptions(select, 'EUR')
    expect(setCurrency).toHaveBeenCalledWith('EUR')
  })
})
