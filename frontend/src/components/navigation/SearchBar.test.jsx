import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SearchBar from './SearchBar'

// Mock react-i18next
vi.mock('react-i18next', () => ({
  I18nextProvider: ({ children }) => children,
  useTranslation: () => ({
    t: (key) => {
      const en = {
        'header.siteSearch': 'Site search',
        'header.searchProductsGiftsMore': 'Search products, gifts and more',
        'header.clearSearch': 'Clear search'
      };
      return en[key] || key;
    }
  })
}))

const navigate = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

describe('SearchBar', () => {
  beforeEach(() => {
    navigate.mockClear()
  })

  it('navigates to shop search results on submit', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <SearchBar />
      </MemoryRouter>,
    )

    await user.type(
      screen.getByLabelText(/Search products/),
      'rose bouquet',
    )
    await user.click(screen.getByRole('button', { name: 'Site search' }))

    expect(navigate).toHaveBeenCalledWith('/shop?search=rose%20bouquet')
  })

  it('does not navigate when the search is empty', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <SearchBar />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Site search' }))

    expect(navigate).not.toHaveBeenCalled()
  })

  it('renders unique input ids and label targets when mounted twice', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <SearchBar />
        <SearchBar />
      </MemoryRouter>,
    )

    const inputs = screen.getAllByRole('searchbox')
    expect(inputs).toHaveLength(2)

    const inputIds = inputs.map((input) => input.id)
    expect(new Set(inputIds).size).toBe(2)
    inputIds.forEach((id) => expect(id).not.toBe(''))

    const labels = screen.getAllByText(/Search products, gifts and more/)
    expect(labels).toHaveLength(2)
    const labelTargets = labels.map((label) => label.getAttribute('for'))
    expect(new Set(labelTargets).size).toBe(2)
    labelTargets.forEach((htmlFor) => expect(inputIds).toContain(htmlFor))

    // Each label resolves to its own input through its htmlFor target.
    expect(
      screen.getAllByLabelText(/Search products, gifts and more/),
    ).toHaveLength(2)

    // Each instance keeps independent state.
    await user.type(inputs[0], 'rose')
    await user.type(inputs[1], 'bouquet')
    expect(inputs[0]).toHaveValue('rose')
    expect(inputs[1]).toHaveValue('bouquet')

    await user.click(screen.getAllByRole('button', { name: 'Site search' })[1])
    expect(navigate).toHaveBeenCalledWith('/shop?search=bouquet')
  })
})
