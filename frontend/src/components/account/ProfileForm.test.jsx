import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ProfileForm from './ProfileForm'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

function renderForm(props = {}, loadRates) {
  return render(
    <AuthProvider>
      <CurrencyProvider loadRates={loadRates}>
        <ProfileForm onSubmit={() => {}} {...props} />
      </CurrencyProvider>
    </AuthProvider>,
  )
}

async function selectCountry(user, countryName) {
  await user.click(
    screen.getByRole('button', { name: /^Country/ }),
  )
  // The search input is a sibling of the listbox, so
  // query it by its unique label. The currency select
  // is also a combobox, but it is labelled
  // "Preferred Currency".
  await user.type(
    screen.getByRole('combobox', { name: 'Search countries' }),
    countryName,
  )
  // Scope the option to the country listbox so the
  // currency <option> elements cannot match.
  await user.click(
    within(screen.getByRole('listbox')).getByRole('option', {
      name: new RegExp(countryName, 'i'),
    }),
  )
}

describe('ProfileForm country and phone integration', () => {
  it('shows the customer name as read-only and omits it from profile edits', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderForm({
      initialValues: {
        firstName: 'Ada',
        lastName: 'Ojo',
        country: 'NG',
        phone: '+2348031234567',
        preferredCurrency: 'NGN',
      },
      onSubmit,
    })

    expect(screen.getByTestId('profile-customer-name')).toHaveTextContent('Ada Ojo')
    expect(screen.queryByLabelText('First Name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Last Name')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(onSubmit).toHaveBeenCalledOnce()
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('firstName')
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('lastName')
  })

  it('places Country before Phone Number', () => {
    renderForm()
    const countryLabel = screen.getByText('Country')
    const phoneLabel = screen.getByText('Phone Number')
    expect(
      countryLabel.compareDocumentPosition(phoneLabel),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows the dialing code as a read-only prefix for the country', async () => {
    const user = userEvent.setup()
    renderForm()
    await selectCountry(user, 'Nigeria')
    // The code appears in the selector trigger and in the
    // read-only phone prefix.
    expect(screen.getAllByText('+234').length).toBe(2)
    const phoneInput = screen.getByLabelText(/Phone Number/)
    expect(phoneInput).toHaveAttribute('type', 'tel')
    // The prefix is a plain span — not an editable field.
    const prefix = screen
      .getAllByText('+234')
      .find((element) => element.classList.contains('phone-input-prefix'))
    expect(prefix).toBeDefined()
    expect(prefix.tagName).toBe('SPAN')
  })

  it('updates the prefix when the country changes', async () => {
    const user = userEvent.setup()
    renderForm()
    await selectCountry(user, 'Nigeria')
    expect(screen.getAllByText('+234').length).toBe(2)
    await selectCountry(user, 'United States')
    expect(screen.getAllByText('+1').length).toBe(2)
    expect(screen.queryByText('+234')).not.toBeInTheDocument()
  })

  it('revalidates the number when the country changes and keeps the digits', async () => {
    const user = userEvent.setup()
    renderForm()
    await selectCountry(user, 'Nigeria')
    const phoneInput = screen.getByLabelText(/Phone Number/)
    await user.type(phoneInput, '08031234567')

    // Valid for Nigeria — no error.
    expect(
      screen.queryByText(/valid phone number/),
    ).not.toBeInTheDocument()

    // The same digits are not a valid US number: the
    // error appears but the entered digits are kept.
    await selectCountry(user, 'United States')
    const phoneInputAfter = screen.getByLabelText(/Phone Number/)
    expect(
      screen.getByText('Enter a valid phone number for the selected country.'),
    ).toBeInTheDocument()
    expect(phoneInputAfter).toHaveValue('08031234567')
    expect(phoneInputAfter).toHaveAttribute('aria-invalid', 'true')
  })

  it('clears the phone error when the country change makes it valid', async () => {
    const user = userEvent.setup()
    renderForm()
    await selectCountry(user, 'United States')
    const phoneInput = screen.getByLabelText(/Phone Number/)
    await user.type(phoneInput, '2125551234')

    await selectCountry(user, 'Nigeria')
    expect(phoneInput).toHaveValue('2125551234')
  })

  it('displays a stored international number without doubling the prefix', () => {
    renderForm({
      initialValues: {
        firstName: 'Chinedu',
        lastName: 'Okafor',
        country: 'NG',
        phone: '+2348031234567',
      },
    })
    expect(screen.getAllByText('+234').length).toBe(2)
    const phoneInput = screen.getByLabelText(/Phone Number/)
    // National digits only — the prefix is not repeated
    // inside the input.
    expect(phoneInput).toHaveValue('8031234567')
  })

  it('submits the phone number in international format', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderForm({
      onSubmit,
      initialValues: {
        firstName: 'Chinedu',
        lastName: 'Okafor',
        country: '',
        phone: '',
        preferredCurrency: 'NGN',
      },
    })
    await selectCountry(user, 'Nigeria')
    await user.type(screen.getByLabelText(/Phone Number/), '08031234567')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(onSubmit).toHaveBeenCalledTimes(1)
    const submitted = onSubmit.mock.calls[0][0]
    expect(submitted.phone).toBe('+2348031234567')
    expect(submitted.country).toBe('NG')
    expect(submitted).not.toHaveProperty('firstName')
    expect(submitted).not.toHaveProperty('lastName')
  })

  it('blocks submission and focuses the first invalid editable field', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderForm({ onSubmit })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getAllByText('Please select your country.')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /^Country/ })).toHaveFocus()
  })
})

describe('ProfileForm currency preference', () => {
  it('offers NGN, USD and EUR with NGN selected by default', () => {
    renderForm()
    const currencySelect = screen.getByLabelText('Display currency')
    expect(currencySelect.tagName).toBe('SELECT')
    expect(currencySelect).toHaveValue('NGN')
    const options = Array.from(
      currencySelect.querySelectorAll('option'),
    ).map((option) => option.textContent)
    expect(options).toEqual([
      'NGN — Nigerian naira',
      'USD — US dollar',
      'EUR — euro',
    ])
  })

  it('submits the selected preferred currency', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderForm({ onSubmit })
    await selectCountry(user, 'Nigeria')
    await user.type(screen.getByLabelText(/Phone Number/), '08031234567')
    await user.selectOptions(
      screen.getByLabelText('Display currency'),
      'USD',
    )
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0].preferredCurrency).toBe('USD')
  })

  it('blocks submission when the stored currency is not supported', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderForm({
      onSubmit,
      initialValues: {
        firstName: 'Ada',
        lastName: 'Ojo',
        country: 'NG',
        phone: '+2348031234567',
        preferredCurrency: 'GBP',
      },
    })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(
      screen.getByText('Please select a valid currency.'),
    ).toBeInTheDocument()
  })

  it('explains that conversion is unavailable until rates are configured', async () => {
    renderForm({}, async () => ({ ...EMPTY_RATE_TABLE }))
    await waitFor(() =>
      expect(
        screen.getByText(
          /Prices are shown in their original currency until verified exchange rates are available/,
        ),
      ).toBeInTheDocument(),
    )
  })
})
