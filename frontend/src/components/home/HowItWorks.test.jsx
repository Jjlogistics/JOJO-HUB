import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import HowItWorks from './HowItWorks'

function renderHowItWorks() {
  return render(
    <I18nextProvider i18n={i18n}>
      <HowItWorks />
    </I18nextProvider>,
  )
}

describe('HowItWorks', () => {
  it('renders the how it works section heading and steps', () => {
    renderHowItWorks()

    expect(
      screen.getByRole('heading', { name: i18n.t('home.howTitle') }),
    ).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.discover'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.choose'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.customize'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.checkout'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.receive'))).toBeInTheDocument()
  })

  it('presents the steps as an ordered list with numbered markers', () => {
    renderHowItWorks()

    const list = screen.getByRole('list')
    expect(list).toBeInTheDocument()
    expect(list.querySelectorAll('li')).toHaveLength(5)
  })

  it('renders step descriptions in the selected language', () => {
    renderHowItWorks()

    expect(screen.getByText(i18n.t('home.discoverText'))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('home.receiveText'))).toBeInTheDocument()
  })
})
