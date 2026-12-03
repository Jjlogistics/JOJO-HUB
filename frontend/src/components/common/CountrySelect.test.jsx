import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CountrySelect from './CountrySelect'
import { countries } from '../../data/countries'
import { getCountries } from 'libphonenumber-js'

function renderCountrySelect(props = {}) {
  const onChange = vi.fn()
  const utils = render(
    <CountrySelect
      id="test-country"
      label="Country"
      value=""
      onChange={onChange}
      {...props}
    />,
  )
  return { onChange, ...utils }
}

describe('CountrySelect', () => {
  it('renders the label and a placeholder trigger', () => {
    renderCountrySelect()
    expect(screen.getByText('Country')).toBeInTheDocument()
    expect(
      screen.getByText('Select your country'),
    ).toBeInTheDocument()
  })

  it('shows the selected country name, flag, and dialing code', () => {
    renderCountrySelect({ value: 'NG' })
    expect(screen.getByText('Nigeria')).toBeInTheDocument()
    expect(screen.getByText('+234')).toBeInTheDocument()
    const trigger = screen.getByRole('button')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox')
  })

  it('opens the listbox with all countries on click', async () => {
    const user = userEvent.setup()
    renderCountrySelect()
    await user.click(screen.getByRole('button'))
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    // The catalog is large; check the option count instead
    // of asserting an exact number.
    const options = screen.getAllByRole('option')
    expect(options.length).toBeGreaterThan(100)
    expect(screen.getByRole('combobox')).toHaveFocus()
  })

  it('sorts country names alphabetically without duplicate country codes', async () => {
    const user = userEvent.setup()
    const originalCountryOrder = countries.map((country) => country.code)
    renderCountrySelect()
    await user.click(screen.getByRole('button'))

    const options = screen.getAllByRole('option')
    const names = options.map((option) =>
      option.querySelector('.country-select-option-name').textContent,
    )
    const collator = new Intl.Collator('en', { sensitivity: 'base' })
    const expectedNames = [...names].sort(collator.compare)
    const ids = options.map((option) => option.id)

    expect(names).toEqual(expectedNames)
    expect(new Set(ids).size).toBe(ids.length)
    expect(countries.map((country) => country.code)).toEqual(originalCountryOrder)
    expect(getCountries().every((code) => originalCountryOrder.includes(code))).toBe(true)
  })

  it('selects a country by clicking an option', async () => {
    const user = userEvent.setup()
    const { onChange } = renderCountrySelect()
    await user.click(screen.getByRole('button'))
    await user.type(screen.getByRole('combobox'), 'Nigeria')
    const option = screen.getByRole('option', { name: /Nigeria/ })
    await user.click(option)
    expect(onChange).toHaveBeenCalledWith('NG')
    // Focus returns to the trigger after selecting.
    expect(screen.getByRole('button')).toHaveFocus()
  })

  it('filters countries by name as the customer types', async () => {
    const user = userEvent.setup()
    renderCountrySelect()
    await user.click(screen.getByRole('button'))
    const search = screen.getByRole('combobox')
    await user.type(search, 'kenya')
    const options = screen.getAllByRole('option')
    expect(options.length).toBe(1)
    expect(options[0]).toHaveTextContent('Kenya')
  })

  it('filters countries by dialing code', async () => {
    const user = userEvent.setup()
    renderCountrySelect()
    await user.click(screen.getByRole('button'))
    const search = screen.getByRole('combobox')
    await user.type(search, '234')
    const options = screen.getAllByRole('option')
    expect(options.length).toBe(1)
    expect(options[0]).toHaveTextContent('Nigeria')
    expect(options[0]).toHaveTextContent('+234')
  })

  it('filters countries by common names', async () => {
    const user = userEvent.setup()
    renderCountrySelect()
    await user.click(screen.getByRole('button'))
    const search = screen.getByRole('combobox')
    await user.type(search, 'usa')
    const options = screen.getAllByRole('option')
    expect(options.some((option) => option.textContent.includes('United States'))).toBe(true)
  })

  it('shows an empty state when nothing matches', async () => {
    const user = userEvent.setup()
    renderCountrySelect()
    await user.click(screen.getByRole('button'))
    await user.type(screen.getByRole('combobox'), 'zzzzz')
    expect(screen.getByRole('status')).toHaveTextContent(
      'No countries match',
    )
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('selects a country with the keyboard', async () => {
    const user = userEvent.setup()
    const { onChange } = renderCountrySelect()
    await user.click(screen.getByRole('button'))
    const secondCountryCode = screen.getAllByRole('option')[1].id.replace('country-option-', '')
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledTimes(1)
    const selectedCode = onChange.mock.calls[0][0]
    expect(selectedCode).toBe(secondCountryCode)
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    renderCountrySelect()
    await user.click(screen.getByRole('button'))
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button')).toHaveFocus()
  })

  it('consumes Escape while open so enclosing dialogs stay open', async () => {
    const user = userEvent.setup()
    let bubbleEscapeSeen = false
    const onBubbleEscape = () => {
      bubbleEscapeSeen = true
    }
    // Simulate an enclosing dialog listening for Escape
    // in the bubble phase.
    document.addEventListener('keydown', onBubbleEscape)
    try {
      renderCountrySelect()
      await user.click(screen.getByRole('button'))
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(bubbleEscapeSeen).toBe(false)
    } finally {
      document.removeEventListener('keydown', onBubbleEscape)
    }
  })

  it('marks the selected option in the listbox', async () => {
    const user = userEvent.setup()
    renderCountrySelect({ value: 'NG' })
    await user.click(screen.getByRole('button'))
    await user.type(screen.getByRole('combobox'), 'nigeria')
    const option = screen.getByRole('option', { name: /Nigeria/ })
    expect(option).toHaveAttribute('aria-selected', 'true')
  })

  it('renders a validation error with the right accessibility wiring', () => {
    renderCountrySelect({ value: '', error: 'Please select your country.' })
    const trigger = screen.getByRole('button')
    expect(trigger).toHaveAttribute('aria-invalid', 'true')
    expect(trigger).toHaveAttribute('aria-describedby', 'test-country-error')
    expect(
      screen.getByRole('alert', { name: '' }),
    ).toHaveTextContent('Please select your country.')
  })

  it('does not render an error region without an error', () => {
    renderCountrySelect()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
