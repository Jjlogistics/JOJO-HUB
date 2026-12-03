import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

describe('Modal accessibility behavior', () => {
  it('labels the dialog by its title and focuses the first control', () => {
    render(
      <>
        <button type="button">Open</button>
        <Modal isOpen onClose={() => {}} title="Edit product">
          <button type="button">Save</button>
        </Modal>
      </>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Edit product' })
    expect(dialog).toHaveAttribute('aria-labelledby')
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()
  })

  it('closes on Escape, traps Tab, restores focus, and preserves body overflow', () => {
    const onClose = vi.fn()
    document.body.style.overflow = 'auto'
    const { rerender } = render(
      <>
        <button type="button">Open</button>
        <Modal isOpen={false} onClose={onClose} title="Dialog">
          <button type="button">Save</button>
          <button type="button">Cancel</button>
        </Modal>
      </>,
    )

    const opener = screen.getByRole('button', { name: 'Open' })
    opener.focus()
    rerender(
      <>
        <button type="button">Open</button>
        <Modal isOpen onClose={onClose} title="Dialog">
          <button type="button">Save</button>
          <button type="button">Cancel</button>
        </Modal>
      </>,
    )

    const cancel = screen.getByRole('button', { name: 'Cancel' })
    cancel.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(
      <>
        <button type="button">Open</button>
        <Modal isOpen={false} onClose={onClose} title="Dialog">
          <button type="button">Save</button>
          <button type="button">Cancel</button>
        </Modal>
      </>,
    )
    expect(opener).toHaveFocus()
    expect(document.body.style.overflow).toBe('auto')
  })
})
