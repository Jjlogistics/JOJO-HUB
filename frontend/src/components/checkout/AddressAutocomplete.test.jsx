import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Mock fetch globally
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

// Mock scrollIntoView for jsdom
Element.prototype.scrollIntoView = vi.fn()

const DEFAULT_PROPS = {
  onChange: vi.fn(),
  onSelectAddress: vi.fn(),
  countryCode: 'US',
  disabled: false,
  error: undefined,
  label: 'Search for your address',
  placeholder: 'Start typing your street, building or address…',
  accessToken: '',
  debounceMs: 10,
}

describe('AddressAutocomplete', () => {
  let AddressAutocomplete

  beforeEach(async () => {
    vi.clearAllMocks()
    mockFetch.mockReset()
    vi.resetModules()
    // Re-stub global fetch after resetModules
    vi.stubGlobal('fetch', mockFetch)
    
    // Import the component fresh each time
    const module = await import('./AddressAutocomplete')
    AddressAutocomplete = module.default
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the search input with label and placeholder', () => {
    render(<AddressAutocomplete {...DEFAULT_PROPS} />)

    expect(screen.getByLabelText('Search for your address *')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Start typing your street, building or address…')).toBeInTheDocument()
  })

  it('shows unconfigured badge when access token is not set', () => {
    render(<AddressAutocomplete {...DEFAULT_PROPS} />)

    expect(screen.getByTitle('Mapbox access token not configured')).toBeInTheDocument()
  })

  it('does not fetch suggestions when access token is not configured', async () => {
    const user = userEvent.setup()
    render(<AddressAutocomplete {...DEFAULT_PROPS} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for debounce
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('shows loading state when fetching', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockResolvedValue(
      new Promise((resolve) =>
        setTimeout(() => {
          resolve({
            ok: true,
            json: async () => ({ features: [] }),
          })
        }, 500),
      ),
    )

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for debounce and check loading state appears
    await waitFor(() => {
      expect(screen.getByText('Searching addresses…')).toBeInTheDocument()
    }, { timeout: 3000 })
  })

  it('shows suggestions when API returns results', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    // First call: geocoding suggestions
    mockFetch
      .mockResolvedValueOnce(
        new Promise((resolve) =>
          setTimeout(() => {
            resolve({
              ok: true,
              json: async () => ({
                features: [
                  {
                    id: 'address.12345',
                    place_name: '123 Main St, New York, NY 10001, United States',
                    text: '123 Main St',
                    place_type: ['address'],
                    context: [
                      { id: 'place.123', text: 'New York', short_code: 'NY' },
                      { id: 'region.456', text: 'New York', short_code: 'NY' },
                      { id: 'postcode.789', text: '10001' },
                      { id: 'country.US', text: 'United States', short_code: 'US' },
                    ],
                  },
                ],
              })
            })
          }, 50),
        ),
      )
      // Second call: place details (use mockResolvedValue to handle multiple calls)
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          features: [
            {
              id: 'address.12345',
              place_name: '123 Main St, New York, NY 10001, United States',
              text: '123 Main St',
              place_type: ['address'],
              context: [
                { id: 'address.12345', text: '123 Main St' },
                { id: 'street.123', text: 'Main St' },
                { id: 'place.123', text: 'New York', short_code: 'NY' },
                { id: 'region.456', text: 'New York', short_code: 'NY' },
                { id: 'postcode.789', text: '10001' },
                { id: 'country.US', text: 'United States', short_code: 'US' },
              ],
            },
          ],
        }),
      })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for fetch to complete, then press ArrowDown to open dropdown
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled()
    }, { timeout: 3000 })

    await user.keyboard('[ArrowDown]')

    // Wait for suggestions to appear
    await waitFor(() => {
      expect(screen.getByText('123 Main St')).toBeInTheDocument()
    }, { timeout: 3000 })

    // Click the suggestion
    await user.click(screen.getByText('123 Main St'))

    // Verify onSelectAddress was called with parsed address
    expect(props.onSelectAddress).toHaveBeenCalledWith(
      expect.objectContaining({
        streetAddress: '123 Main St',
        city: 'New York',
        stateRegion: 'New York',
        postalCode: '10001',
        country: 'US',
      }),
      expect.any(Object),
    )
  })

  it('requests and displays suggestions for 24100 Pecan Grove Lane without keyboard input', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            id: 'address.pecan-grove',
            place_name: '24100 Pecan Grove Lane, Richmond, Texas',
            text: '24100 Pecan Grove Lane',
            context: [],
          },
        ],
      }),
    })

    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    fireEvent.change(input, { target: { value: '24100 Pecan Grove Lane' } })

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('option')).toHaveTextContent('24100 Pecan Grove Lane')
    })

    const requestUrl = new URL(mockFetch.mock.calls[0][0])
    expect(requestUrl.origin + requestUrl.pathname).toBe(
      'https://api.mapbox.com/geocoding/v5/mapbox.places/24100%20Pecan%20Grove%20Lane.json',
    )
    expect(requestUrl.searchParams.get('autocomplete')).toBe('true')
    expect(requestUrl.searchParams.get('types')).toBe('address')
    expect(requestUrl.searchParams.get('country')).toBe('us')
    expect(requestUrl.searchParams.get('access_token')).toBe('test-token')
  })

  it('shows no-results message when API returns zero results', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ features: [] }),
    })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, 'nonexistent address')

    // Wait for debounce
    await waitFor(() => {
      expect(screen.getByText('No addresses found. Try a different search or enter manually below.')).toBeInTheDocument()
    }, { timeout: 3000 })
  })

  it('shows error message when API fails', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
    })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for debounce
    await waitFor(() => {
      expect(screen.getByText('Unable to load suggestions. Please enter your address manually.')).toBeInTheDocument()
    }, { timeout: 3000 })
  })

  it('shows error message when API returns 429 rate limit', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockResolvedValue({
      ok: false,
      status: 429,
    })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    await waitFor(() => {
      expect(screen.getByText('Unable to load suggestions. Please enter your address manually.')).toBeInTheDocument()
    }, { timeout: 3000 })
  })

  it('shows error message on network failure', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockRejectedValue(new Error('Network error'))

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    await waitFor(() => {
      expect(screen.getByText('Unable to load suggestions. Please enter your address manually.')).toBeInTheDocument()
    }, { timeout: 3000 })
  })

  it('supports keyboard navigation', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    // First call: geocoding suggestions
    mockFetch
      .mockResolvedValueOnce(
        new Promise((resolve) =>
          setTimeout(() => {
            resolve({
              ok: true,
              json: async () => ({
                features: [
                  {
                    id: 'address.12345',
                    place_name: '123 Main St, New York, NY 10001, United States',
                    text: '123 Main St',
                    place_type: ['address'],
                    context: [
                      { id: 'place.123', text: 'New York' },
                      { id: 'region.456', text: 'New York' },
                      { id: 'country.US', text: 'United States', short_code: 'US' },
                    ],
                  },
                  {
                    id: 'address.67890',
                    place_name: '123 Main St, Los Angeles, CA 90001, United States',
                    text: '123 Main St',
                    place_type: ['address'],
                    context: [
                      { id: 'place.789', text: 'Los Angeles' },
                      { id: 'region.101', text: 'California' },
                      { id: 'country.US', text: 'United States', short_code: 'US' },
                    ],
                  },
                ],
              })
            })
          }, 50),
        ),
      )
      // Second call: place details for any suggestion (match by ID)
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          features: [
            {
              id: 'address.12345',
              place_name: '123 Main St, New York, NY 10001, United States',
              text: '123 Main St',
              place_type: ['address'],
              context: [
                { id: 'address.12345', text: '123 Main St' },
                { id: 'street.123', text: 'Main St' },
                { id: 'place.123', text: 'New York', short_code: 'NY' },
                { id: 'region.456', text: 'New York', short_code: 'NY' },
                { id: 'postcode.789', text: '10001' },
                { id: 'country.US', text: 'United States', short_code: 'US' },
              ],
            },
          ],
        }),
      })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for fetch to complete, then navigate with arrow keys
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled()
    }, { timeout: 3000 })

    await user.keyboard('[ArrowDown]')
    await user.keyboard('[Enter]')

    expect(props.onSelectAddress).toHaveBeenCalled()
  })

  it('calls the selection callback only once for the same suggestion', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            id: 'address.single-selection',
            text: '10 Main Street',
            place_name: '10 Main Street, Toronto, Canada',
            address: '10',
            context: [{ id: 'country.ca', text: 'Canada', short_code: 'ca' }],
          },
        ],
      }),
    })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)
    await user.type(
      screen.getByPlaceholderText('Start typing your street, building or address…'),
      '10 Main',
    )
    const suggestion = await screen.findByRole('option')
    const requestCount = mockFetch.mock.calls.length

    fireEvent.click(suggestion)
    fireEvent.click(suggestion)

    expect(props.onSelectAddress).toHaveBeenCalledOnce()
    expect(mockFetch).toHaveBeenCalledTimes(requestCount)
    expect(props.onSelectAddress).toHaveBeenCalledWith(
      expect.objectContaining({
        streetAddress: '10 Main Street',
        country: 'CA',
      }),
      expect.any(Object),
    )
  })

  it('reads international address fields from Mapbox properties context', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            id: 'address.london',
            text: 'Baker Street',
            properties: {
              name: 'Baker Street',
              address: { address_number: '221B' },
              context: {
                country: { country_code: 'gb-eng', name: 'United Kingdom' },
                region: { name: 'England' },
                place: { name: 'London' },
                postcode: { name: 'NW1 6XE' },
              },
            },
          },
        ],
      }),
    })
    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)
    await user.type(
      screen.getByPlaceholderText('Start typing your street, building or address…'),
      'Baker Street',
    )
    await user.click(await screen.findByRole('option'))

    expect(props.onSelectAddress).toHaveBeenCalledWith(
      {
        streetAddress: '221B Baker Street',
        city: 'London',
        stateRegion: 'England',
        postalCode: 'NW1 6XE',
        country: 'GB',
      },
      expect.any(Object),
    )
  })

  it('clears query when clear button is clicked', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token' }

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ features: [] }),
    })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for suggestions to appear
    await waitFor(() => {
      expect(input.value).toBe('123 Main')
    }, { timeout: 3000 })

    // Click clear button
    await user.click(screen.getByLabelText('Clear address search'))

    expect(input.value).toBe('')
    expect(props.onChange).toHaveBeenCalledWith('')
  })

  it('disables input when disabled prop is true', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token', disabled: true }

    render(<AddressAutocomplete {...props} />)

    expect(screen.getByPlaceholderText('Start typing your street, building or address…')).toBeDisabled()
  })

  it('filters by country code', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: 'test-token', countryCode: 'GB' }

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ features: [] }),
    })

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Main')

    // Wait for debounce
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled()
      const calledUrl = mockFetch.mock.calls[0][0]
      expect(calledUrl).toContain('country=gb')
    }, { timeout: 3000 })
  })

  it('allows manual address entry when service is unavailable', async () => {
    const props = { ...DEFAULT_PROPS, accessToken: '' } // No token = manual entry mode

    const user = userEvent.setup()
    render(<AddressAutocomplete {...props} />)

    const input = screen.getByPlaceholderText('Start typing your street, building or address…')
    await user.type(input, '123 Manual Street, Custom City, CC 99999')

    expect(input.value).toBe('123 Manual Street, Custom City, CC 99999')
    expect(props.onChange).toHaveBeenCalledWith('123 Manual Street, Custom City, CC 99999')
    expect(mockFetch).not.toHaveBeenCalled()
  })
})