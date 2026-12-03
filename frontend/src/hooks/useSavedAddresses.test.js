import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockListAddresses, mockAddAddress, mockUpdateAddress, mockDeleteAddress, mockSetDefaultAddress } = vi.hoisted(() => ({
  mockListAddresses: vi.fn(),
  mockAddAddress: vi.fn(),
  mockUpdateAddress: vi.fn(),
  mockDeleteAddress: vi.fn(),
  mockSetDefaultAddress: vi.fn(),
}))

vi.mock('../services/addressService', () => ({
  MAX_SAVED_ADDRESSES: 15,
  listAddresses: mockListAddresses,
  addAddress: mockAddAddress,
  updateAddress: mockUpdateAddress,
  deleteAddress: mockDeleteAddress,
  setDefaultAddress: mockSetDefaultAddress,
}))

const { mockUseAuth } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
}))

vi.mock('./useAuth', () => ({
  useAuth: () => mockUseAuth(),
}))

import { renderHook, act } from '@testing-library/react'
import { useSavedAddresses } from './useSavedAddresses'

function renderUseSavedAddresses(authReturn = { user: { uid: 'user-1' } }) {
  mockUseAuth.mockReturnValue(authReturn)
  return renderHook(() => useSavedAddresses())
}

describe('useSavedAddresses hook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockListAddresses.mockResolvedValue([])
    mockAddAddress.mockResolvedValue({ id: 'new-addr' })
    mockUpdateAddress.mockResolvedValue({ id: 'addr-1' })
    mockDeleteAddress.mockResolvedValue({ id: 'addr-1' })
    mockSetDefaultAddress.mockResolvedValue({ id: 'addr-1' })
  })

  it('returns idle state when no user is signed in', () => {
    const { result } = renderUseSavedAddresses({ user: null })
    expect(result.current.addresses).toEqual([])
    expect(result.current.status).toBe('idle')
    expect(result.current.isPending).toBe(false)
  })

  it('loads addresses when user is signed in', async () => {
    mockListAddresses.mockResolvedValue([
      { id: 'addr-1', label: 'Home', firstName: 'Amara', lastName: 'Okafor' },
    ])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await Promise.resolve()
    })
    expect(result.current.addresses).toHaveLength(1)
    expect(result.current.status).toBe('ready')
    expect(mockListAddresses).toHaveBeenCalledWith('user-1')
  })

  it('handles load error', async () => {
    mockListAddresses.mockRejectedValue(new Error('Network error'))
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await Promise.resolve()
    })
    expect(result.current.status).toBe('error')
    expect(result.current.error).not.toBeNull()
  })

  it('addAddress calls addressService.addAddress and refreshes', async () => {
    mockListAddresses.mockResolvedValue([{ id: 'addr-1' }])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await result.current.addAddress({ label: 'Home', firstName: 'A' })
    })

    expect(mockAddAddress).toHaveBeenCalledWith('user-1', expect.objectContaining({ label: 'Home' }))
    expect(result.current.addresses).toHaveLength(1)
    expect(result.current.isPending).toBe(false)
  })

  it('updateAddress calls addressService.updateAddress and refreshes', async () => {
    mockListAddresses.mockResolvedValue([{ id: 'addr-1' }])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await result.current.updateAddress('addr-1', { label: 'Work' })
    })

    expect(mockUpdateAddress).toHaveBeenCalledWith('user-1', 'addr-1', expect.objectContaining({ label: 'Work' }))
  })

  it('removeAddress calls addressService.deleteAddress and refreshes', async () => {
    mockListAddresses.mockResolvedValue([])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await result.current.removeAddress('addr-1')
    })

    expect(mockDeleteAddress).toHaveBeenCalledWith('user-1', 'addr-1')
  })

  it('setDefaultAddress calls addressService.setDefaultAddress and refreshes', async () => {
    mockListAddresses.mockResolvedValue([{ id: 'addr-1' }])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await result.current.setDefaultAddress('addr-1')
    })

    expect(mockSetDefaultAddress).toHaveBeenCalledWith('user-1', 'addr-1')
  })

  it('refresh re-loads addresses', async () => {
    mockListAddresses.mockResolvedValue([{ id: 'addr-1' }])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await result.current.refresh()
    })

    expect(mockListAddresses).toHaveBeenCalledTimes(2)
    expect(result.current.addresses).toHaveLength(1)
    expect(result.current.status).toBe('ready')
  })

  it('refresh re-loads addresses after initial load', async () => {
    mockListAddresses.mockResolvedValue([{ id: 'addr-1' }])
    const { result } = renderUseSavedAddresses({ user: { uid: 'user-1' } })

    await act(async () => {
      await Promise.resolve()
    })
    expect(result.current.addresses).toHaveLength(1)
    expect(result.current.status).toBe('ready')

    await act(async () => {
      await result.current.refresh()
    })

    expect(mockListAddresses).toHaveBeenCalledTimes(2)
    expect(result.current.addresses).toHaveLength(1)
    expect(result.current.status).toBe('ready')
  })
})
