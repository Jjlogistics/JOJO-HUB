import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CategoryMenu from './CategoryMenu'
import { categories } from '../../data/categories'

describe('CategoryMenu links', () => {
  it('links each category to the shop category filter', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <CategoryMenu />
      </MemoryRouter>,
    )

    await user.click(
      screen.getByRole('button', { name: /categories/i }),
    )

    const menu = await screen.findByRole('menu')
    const links = within(menu).getAllByRole('menuitem')
    expect(links.length).toBe(categories.length)

    const flowerLink = within(menu).getByRole('menuitem', {
      name: 'Flower',
    })
    expect(flowerLink).toHaveAttribute('href', '/shop?category=flower')
  })
})
