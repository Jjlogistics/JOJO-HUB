import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DeliveryForm from './DeliveryForm'

vi.mock('../../config/mapbox', () => ({
  getAccessToken: () => 'test-public-token',
}))

const mockFetch = vi.fn()
Element.prototype.scrollIntoView = vi.fn()

const initialValues = {
  country: 'US',
  firstName: 'Alex',
  lastName: 'Morgan',
  phone: '4155550132',
  email: 'alex@example.com',
  addressSearch: '',
  streetAddress: 'Old Street',
  apartment: 'Unit 4',
  city: 'Old City',
  stateRegion: 'Old Region',
  postalCode: '90210',
}

function renderDeliveryForm() {
  const onSubmit = vi.fn()
  render(<DeliveryForm initialValues={initialValues} onSubmit={onSubmit} />)
  return { onSubmit }
}

async function showSuggestion(feature) {
  mockFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ features: [feature] }),
  })
  const input = screen.getByPlaceholderText('Start typing your street, building or address…')
  fireEvent.change(input, { target: { value: feature.text || 'address' } })
  await screen.findByRole('option')
  return input
}

function fieldValue(field) {
  return document.getElementById(`checkout-${field}`).value
}

describe('DeliveryForm Mapbox address selection', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    vi.stubGlobal('fetch', mockFetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('populates controlled fields on mouse selection and preserves unrelated data', async () => {
    const user = userEvent.setup()
    const { onSubmit } = renderDeliveryForm()
    const input = await showSuggestion({
      id: 'address.pecan-grove',
      address: '24100',
      text: 'Pecan Grove Lane',
      place_name: '24100 Pecan Grove Lane, Richmond, Texas 77406, United States',
      context: [
        { id: 'place.richmond', text: 'Richmond' },
        { id: 'region.texas', text: 'Texas' },
        { id: 'postcode.77406', text: '77406' },
        { id: 'country.us', text: 'United States', short_code: 'us' },
      ],
    })

    await user.click(screen.getByRole('option'))

    expect(mockFetch).toHaveBeenCalledOnce()
    expect(fieldValue('streetAddress')).toBe('24100 Pecan Grove Lane')
    expect(fieldValue('city')).toBe('Richmond')
    expect(fieldValue('stateRegion')).toBe('Texas')
    expect(fieldValue('postalCode')).toBe('77406')
    expect(screen.getByText('United States')).toBeInTheDocument()
    expect(fieldValue('firstName')).toBe('Alex')
    expect(fieldValue('lastName')).toBe('Morgan')
    expect(fieldValue('phone')).toBe('4155550132')
    expect(fieldValue('apartment')).toBe('Unit 4')

    fireEvent.change(document.getElementById('checkout-streetAddress'), {
      target: { value: '24100 Pecan Grove Lane, Apt 5' },
    })
    expect(fieldValue('streetAddress')).toBe('24100 Pecan Grove Lane, Apt 5')

    await user.click(screen.getByRole('button', { name: 'Continue to Delivery' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
    expect(onSubmit.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        firstName: 'Alex',
        lastName: 'Morgan',
        phone: '+14155550132',
        email: 'alex@example.com',
        apartment: 'Unit 4',
        streetAddress: '24100 Pecan Grove Lane, Apt 5',
        city: 'Richmond',
        stateRegion: 'Texas',
        postalCode: '77406',
        country: 'US',
      }),
    )
    expect(input).toHaveValue('Pecan Grove Lane')
  })

  it('populates international fields on keyboard selection', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    const input = await showSuggestion({
      id: 'address.baker-street',
      address: '221B',
      text: 'Baker Street',
      place_name: '221B Baker Street, London, England, NW1 6XE, United Kingdom',
      context: [
        { id: 'locality.london', text: 'London' },
        { id: 'region.england', text: 'England' },
        { id: 'postcode.nw1-6xe', text: 'NW1 6XE' },
        { id: 'country.gb', text: 'United Kingdom', short_code: 'gb-eng' },
      ],
    })

    await user.click(input)
    await user.keyboard('{ArrowDown}{Enter}')

    expect(mockFetch).toHaveBeenCalledOnce()
    expect(fieldValue('streetAddress')).toBe('221B Baker Street')
    expect(fieldValue('city')).toBe('London')
    expect(fieldValue('stateRegion')).toBe('England')
    expect(fieldValue('postalCode')).toBe('NW1 6XE')
    expect(screen.getByText('United Kingdom')).toBeInTheDocument()
  })

  it('preserves Mapbox fields when the region and city are absent from GeoNames', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    await showSuggestion({
      id: 'address.unlisted-locality',
      address: '42',
      text: 'Example Road',
      context: [
        { id: 'place.example-locality', text: 'Example Locality' },
        { id: 'region.example-region', text: 'Example Region' },
        { id: 'postcode.12345', text: '12345' },
        { id: 'country.us', text: 'United States', short_code: 'us' },
      ],
    })

    await user.click(screen.getByRole('option'))

    const stateField = document.getElementById('checkout-stateRegion')
    const cityField = document.getElementById('checkout-city')
    expect(stateField).toHaveValue('Example Region')
    expect(cityField).toHaveValue('Example Locality')

    await user.click(stateField)
    await screen.findByRole('option', { name: 'Texas' })
    expect(stateField).toHaveValue('Example Region')

    await user.click(cityField)
    await screen.findByText('No matching suggestions. You can enter any value manually.')
    expect(stateField).toHaveValue('Example Region')
    expect(cityField).toHaveValue('Example Locality')
    expect(fieldValue('streetAddress')).toBe('42 Example Road')
    expect(fieldValue('postalCode')).toBe('12345')
  })

  it('leaves existing values untouched when the selected feature lacks components', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    await showSuggestion({
      id: 'address.main-street',
      text: 'Main Street',
      place_name: 'Main Street',
      context: [],
    })

    await user.click(screen.getByRole('option'))

    expect(fieldValue('streetAddress')).toBe('Main Street')
    expect(fieldValue('city')).toBe('Old City')
    expect(fieldValue('stateRegion')).toBe('Old Region')
    expect(fieldValue('postalCode')).toBe('90210')
    expect(screen.getByText('United States')).toBeInTheDocument()
    expect(fieldValue('firstName')).toBe('Alex')
    expect(fieldValue('phone')).toBe('4155550132')
    expect(fieldValue('apartment')).toBe('Unit 4')
  })

  it('clears country-dependent address fields when the customer changes country', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    await showSuggestion({
      id: 'address.pecan-grove',
      address: '24100',
      text: 'Pecan Grove Lane',
      context: [
        { id: 'place.richmond', text: 'Richmond' },
        { id: 'region.texas', text: 'Texas' },
        { id: 'postcode.77406', text: '77406' },
        { id: 'country.us', text: 'United States', short_code: 'us' },
      ],
    })
    await user.click(screen.getByRole('option'))
    await user.click(screen.getByRole('button', { name: /Country/ }))
    await user.type(screen.getByRole('combobox', { name: 'Search countries' }), 'Canada')
    await user.click(screen.getByRole('option', { name: /Canada/ }))

    expect(screen.getByText('Canada')).toBeInTheDocument()
    expect(screen.getByLabelText(/Province/)).toBeInTheDocument()
    expect(fieldValue('stateRegion')).toBe('')
    expect(fieldValue('city')).toBe('')
    expect(fieldValue('postalCode')).toBe('')
    expect(fieldValue('streetAddress')).toBe('24100 Pecan Grove Lane')
    expect(fieldValue('firstName')).toBe('Alex')
    expect(fieldValue('apartment')).toBe('Unit 4')
  })

  it('clears manually entered region, city, and postal code but preserves other fields on country change', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()

    await user.click(screen.getByRole('button', { name: /Country/ }))
    await user.type(screen.getByRole('combobox', { name: 'Search countries' }), 'Canada')
    await user.click(screen.getByRole('option', { name: /Canada/ }))

    expect(fieldValue('stateRegion')).toBe('')
    expect(fieldValue('city')).toBe('')
    expect(fieldValue('postalCode')).toBe('')
    expect(fieldValue('streetAddress')).toBe('Old Street')
    expect(fieldValue('firstName')).toBe('Alex')
    expect(fieldValue('phone')).toBe('4155550132')
    expect(fieldValue('apartment')).toBe('Unit 4')
  })

  it('clears old Mapbox subdivisions when a new-country feature omits them', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    await showSuggestion({
      id: 'address.pecan-grove',
      address: '24100',
      text: 'Pecan Grove Lane',
      context: [
        { id: 'place.richmond', text: 'Richmond' },
        { id: 'region.texas', text: 'Texas' },
        { id: 'country.us', text: 'United States', short_code: 'us' },
      ],
    })
    await user.click(screen.getByRole('option'))

    await showSuggestion({
      id: 'address.yonge-street',
      address: '10',
      text: 'Yonge Street',
      context: [
        { id: 'country.ca', text: 'Canada', short_code: 'ca' },
      ],
    })
    await user.click(screen.getByRole('option'))

    expect(screen.getByText('Canada')).toBeInTheDocument()
    expect(fieldValue('stateRegion')).toBe('')
    expect(fieldValue('city')).toBe('')
    expect(fieldValue('firstName')).toBe('Alex')
    expect(fieldValue('apartment')).toBe('Unit 4')
  })

  it('clears only the Mapbox-derived city when its selected state is edited', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    await showSuggestion({
      id: 'address.pecan-grove',
      address: '24100',
      text: 'Pecan Grove Lane',
      context: [
        { id: 'place.richmond', text: 'Richmond' },
        { id: 'region.texas', text: 'Texas' },
        { id: 'postcode.77406', text: '77406' },
        { id: 'country.us', text: 'United States', short_code: 'us' },
      ],
    })
    await user.click(screen.getByRole('option'))
    fireEvent.change(screen.getByLabelText('State *'), {
      target: { value: 'Oklahoma' },
    })

    expect(fieldValue('stateRegion')).toBe('Oklahoma')
    expect(fieldValue('city')).toBe('')
    expect(fieldValue('streetAddress')).toBe('24100 Pecan Grove Lane')
    expect(fieldValue('postalCode')).toBe('77406')
  })

  it('keeps incomplete state and city values editable without matching suggestions', async () => {
    renderDeliveryForm()

    const stateField = document.getElementById('checkout-stateRegion')
    const cityField = screen.getByLabelText('City *')
    fireEvent.focus(stateField)
    await screen.findByRole('option', { name: 'Texas' })
    fireEvent.change(screen.getByLabelText('State *'), {
      target: { value: 'Unlisted region' },
    })
    fireEvent.focus(cityField)
    await screen.findByText('No matching suggestions. You can enter any value manually.')
    fireEvent.change(cityField, {
      target: { value: 'A manually entered locality' },
    })

    expect(fieldValue('stateRegion')).toBe('Unlisted region')
    expect(fieldValue('city')).toBe('A manually entered locality')
    expect(stateField).toBeEnabled()
    expect(cityField).toBeEnabled()
  })

  it('filters subdivision and city suggestions by the current country and state', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    const stateField = screen.getByLabelText('State *')
    await user.click(stateField)
    await screen.findByRole('option', { name: 'Texas' })
    expect(screen.queryByRole('option', { name: 'Ontario' })).not.toBeInTheDocument()

    fireEvent.change(stateField, { target: { value: 'Texas' } })
    await user.click(screen.getByRole('option', { name: 'Texas' }))
    expect(stateField).toHaveValue('Texas')

    const cityField = screen.getByLabelText('City *')
    await user.click(cityField)
    await user.clear(cityField)
    await user.type(cityField, 'Houston')
    expect(cityField).toHaveAttribute('aria-expanded', 'true')
    await screen.findByRole('option', { name: 'Houston' })
    expect(screen.queryByRole('option', { name: 'Toronto' })).not.toBeInTheDocument()
  })

  it('supports keyboard selection and clears a known city when its state changes', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    const stateField = screen.getByLabelText('State *')
    await user.click(stateField)
    fireEvent.change(stateField, { target: { value: 'Texas' } })
    await screen.findByRole('option', { name: 'Texas' })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(stateField).toHaveValue('Texas')

    const cityField = screen.getByLabelText('City *')
    await user.click(cityField)
    await user.clear(cityField)
    fireEvent.change(cityField, { target: { value: 'Houston' } })
    await screen.findByRole('option', { name: 'Houston' })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(cityField).toHaveValue('Houston')

    await user.click(stateField)
    await user.clear(stateField)
    await user.type(stateField, 'Oklahoma')
    await screen.findByRole('option', { name: 'Oklahoma' })
    await user.click(screen.getByRole('option', { name: 'Oklahoma' }))
    expect(cityField).toHaveValue('')
    await user.click(cityField)
    await user.type(cityField, 'Oklahoma')
    await screen.findByRole('option', { name: 'Oklahoma City' })
    expect(screen.queryByRole('option', { name: 'Houston' })).not.toBeInTheDocument()
  })

  it('clears directory-selected state and city when the country changes', async () => {
    const user = userEvent.setup()
    renderDeliveryForm()
    const stateField = screen.getByLabelText('State *')
    await user.click(stateField)
    fireEvent.change(stateField, { target: { value: 'Texas' } })
    await screen.findByRole('option', { name: 'Texas' })
    await user.click(screen.getByRole('option', { name: 'Texas' }))

    const cityField = screen.getByLabelText('City *')
    await user.click(cityField)
    await user.clear(cityField)
    await user.type(cityField, 'Houston')
    await screen.findByRole('option', { name: 'Houston' })
    await user.click(screen.getByRole('option', { name: 'Houston' }))

    await user.click(screen.getByRole('button', { name: /Country/ }))
    await user.type(screen.getByRole('combobox', { name: 'Search countries' }), 'Canada')
    await user.click(screen.getByRole('option', { name: /Canada/ }))

    expect(fieldValue('stateRegion')).toBe('')
    expect(fieldValue('city')).toBe('')
    expect(fieldValue('postalCode')).toBe('')
    await user.click(screen.getByLabelText('Province *'))
    await screen.findByRole('option', { name: 'Alberta' })
    expect(screen.queryByRole('option', { name: 'Texas' })).not.toBeInTheDocument()
  }, 10000)

  it('falls back to manual entry when a country has no subdivision data', async () => {
    render(
      <DeliveryForm
        initialValues={{ ...initialValues, country: 'AQ', phone: '' }}
        onSubmit={vi.fn()}
      />,
    )

    const stateField = document.getElementById('checkout-stateRegion')
    fireEvent.focus(stateField)
    await screen.findByText('No matching suggestions. You can enter any value manually.')
    fireEvent.change(stateField, { target: { value: 'Manual region' } })

    const cityField = screen.getByLabelText('City *')
    fireEvent.focus(cityField)
    await screen.findByText('No matching suggestions. You can enter any value manually.')
    fireEvent.change(cityField, { target: { value: 'Manual city' } })

    expect(stateField).toHaveValue('Manual region')
    expect(cityField).toHaveValue('Manual city')
  })

  it('keeps the required delivery fields in the expected order', () => {
    renderDeliveryForm()

    const labels = [...document.querySelectorAll('.checkout-delivery-form label')]
      .map((label) => label.textContent.replace(/\s+/g, ' ').trim())
    const indexOf = (label) => labels.findIndex((text) => text.startsWith(label))
    const fieldOrder = [
      indexOf('Country'),
      indexOf('First Name'),
      indexOf('Last Name'),
      indexOf('Phone Number'),
      indexOf('Search for your address'),
      indexOf('Street Address'),
      indexOf('Apartment / Unit / Suite'),
      indexOf('State'),
      indexOf('City'),
      indexOf('ZIP Code'),
    ]

    expect(fieldOrder.every((index) => index >= 0)).toBe(true)
    expect(fieldOrder).toEqual([...fieldOrder].sort((a, b) => a - b))
  })

  it('displays saved address values in their corresponding editable fields', () => {
    const savedAddressValues = {
      ...initialValues,
      country: 'CA',
      streetAddress: '10 Yonge Street',
      apartment: 'Suite 8',
      stateRegion: 'Ontario',
      city: 'Toronto',
      postalCode: 'M5E 1R4',
    }
    render(
      <DeliveryForm
        initialValues={savedAddressValues}
        savedAddresses={[{
          id: 'saved-address-1',
          label: 'Home',
          firstName: 'Alex',
          lastName: 'Morgan',
          phone: '+14155550132',
          country: 'CA',
          street: '10 Yonge Street',
          apartment: 'Suite 8',
          stateRegion: 'Ontario',
          city: 'Toronto',
          postalCode: 'M5E 1R4',
        }]}
        selectedAddressId="saved-address-1"
        onSelectAddress={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )

    expect(screen.getByText('Canada')).toBeInTheDocument()
    expect(fieldValue('streetAddress')).toBe('10 Yonge Street')
    expect(fieldValue('apartment')).toBe('Suite 8')
    expect(fieldValue('stateRegion')).toBe('Ontario')
    expect(fieldValue('city')).toBe('Toronto')
    expect(fieldValue('postalCode')).toBe('M5E 1R4')
    expect(screen.getByPlaceholderText('Start typing your street, building or address…')).toBeDisabled()
  })
})
