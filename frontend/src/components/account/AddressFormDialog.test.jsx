import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AddressFormDialog from './AddressFormDialog'

const savedAddress = {
  id: 'addr-1',
  label: 'Home',
  firstName: 'Chinedu',
  lastName: 'Okafor',
  phone: '+2348031234567',
  country: 'NG',
  street: '12 Marina Road',
  apartment: '',
  city: 'Lagos',
  stateRegion: 'Lagos',
  postalCode: '100001',
  isDefault: true,
}

const validAddress = {
  label: 'Home',
  firstName: 'Chinedu',
  lastName: 'Okafor',
  phone: '+2348031234567',
  country: 'NG',
  streetAddress: '12 Marina Road',
  apartment: '',
  city: 'Lagos',
  stateRegion: 'Lagos',
  postalCode: '100001',
}

async function selectCountry(user, countryName) {
  await user.click(
    screen.getByRole('button', { name: /^Country/ }),
  )
  await user.type(
    screen.getByRole('combobox', { name: 'Search countries' }),
    countryName,
  )
  await user.click(
    screen.getByRole('option', { name: new RegExp(countryName, 'i') }),
  )
}

describe('AddressFormDialog country and phone integration', () => {
  it('edits a saved address without doubling the dialing prefix', () => {
    render(
      <AddressFormDialog
        address={savedAddress}
        onSubmit={() => {}}
        onClose={() => {}}
      />,
    )
    // The stored E.164 number is shown as national
    // digits next to the read-only +234 prefix.
    expect(screen.getAllByText('+234').length).toBe(2)
    expect(screen.getByLabelText(/Phone Number/)).toHaveValue(
      '8031234567',
    )
  })

  it('submits an edited address in international format', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(
      <AddressFormDialog
        address={savedAddress}
        onSubmit={onSubmit}
        onClose={() => {}}
      />,
    )
    await user.click(
      screen.getByRole('button', { name: 'Save Changes' }),
    )
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0].phone).toBe('+2348031234567')
  })

  it('revalidates the phone when the country changes', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(
      <AddressFormDialog
        address={savedAddress}
        onSubmit={onSubmit}
        onClose={() => {}}
      />,
    )
    // The Nigerian number is not valid for the US.
    await selectCountry(user, 'United States')
    expect(
      screen.getByText('Enter a valid phone number for the selected country.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Phone Number/)).toHaveValue(
      '8031234567',
    )

    await user.click(
      screen.getByRole('button', { name: 'Save Changes' }),
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('keeps a valid number valid when switching to a country that accepts it', async () => {
    const user = userEvent.setup()
    render(
      <AddressFormDialog
        address={{ ...savedAddress, phone: '+12125551234', country: 'US' }}
        onSubmit={() => {}}
        onClose={() => {}}
      />,
    )
    expect(screen.getAllByText('+1').length).toBe(2)
    expect(screen.getByLabelText(/Phone Number/)).toHaveValue(
      '2125551234',
    )
    // Switching back to Nigeria revalidates the digits.
    await selectCountry(user, 'Nigeria')
    expect(
      screen.getByText('Enter a valid phone number for the selected country.'),
    ).toBeInTheDocument()
  })

  it('Escape closes the country listbox before the dialog', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <AddressFormDialog
        address={validAddress}
        onSubmit={() => {}}
        onClose={onClose}
      />,
    )
    await user.click(
      screen.getByRole('button', { name: /^Country/ }),
    )
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    // First Escape closes the listbox only.
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()

    // With the listbox closed, Escape closes the dialog.
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
