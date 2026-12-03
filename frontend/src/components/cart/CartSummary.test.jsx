import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CartSummary from './CartSummary'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'
import { formatPrice } from '../../utils/formatters'

describe('CartSummary promotions', () => {
  it('shows the server-previewed welcome discount in NGN', async () => {
    const { container } = render(
      <MemoryRouter>
        <AuthProvider>
          <CurrencyProvider loadRates={async () => ({ ...EMPTY_RATE_TABLE })}>
            <CartSummary
              subtotals={{ NGN: 200000 }}
              cartItems={[]}
              promotionPreview={{
                status: 'ready',
                subtotalKobo: 20000000,
                welcomePromotion: {
                  id: 'WELCOME10',
                  discountKobo: 2000000,
                },
              }}
            />
          </CurrencyProvider>
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Welcome discount (10%)')).toBeInTheDocument()
    expect(screen.getByText('Welcome discount (10%)')
      .closest('.cart-summary-row')
      .querySelector('.cart-summary-value').textContent.replace(/\s/g, ''))
      .toContain(formatPrice(20000, 'NGN').replace(/\s/g, ''))
    expect(container.querySelector('.cart-summary-total-value').textContent.replace(/\s/g, ''))
      .toBe(formatPrice(180000, 'NGN').replace(/\s/g, ''))
    expect(screen.getByText(/Special-delivery charges remain/)).toBeInTheDocument()
  })
})
