import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}))

vi.mock('./apiClient', () => ({
  apiClient: { get: mocks.get, patch: mocks.patch },
}))

import {
  buildProfileDocument,
  createProfile,
  getProfile,
  pickEditableProfileFields,
  updateProfile,
} from './profileService'

const profileInput = {
  firstName: 'Ada',
  lastName: 'Ojo',
  email: 'ada@example.com',
  country: 'NG',
  phone: '08031234567',
}

describe('MongoDB profile API service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('normalizes profile data for the account flow', () => {
    expect(buildProfileDocument({
      uid: 'user-123',
      ...profileInput,
      preferredCurrency: 'NGN',
    })).toMatchObject({
      uid: 'user-123',
      firstName: 'Ada',
      lastName: 'Ojo',
      country: 'NG',
      countryCode: '+234',
      phone: '+2348031234567',
      preferredCurrency: 'NGN',
    })
  })

  it('only picks fields that the customer is allowed to edit', () => {
    expect(pickEditableProfileFields({
      email: 'changed@example.com',
      firstName: 'Ada',
      lastName: 'Ojo',
      country: 'NG',
      phone: '+2348031234567',
      uid: 'other-user',
    })).toEqual({
      firstName: 'Ada',
      lastName: 'Ojo',
      country: 'NG',
      phone: '+2348031234567',
    })
  })

  it('creates a profile through the authenticated Express API', async () => {
    await expect(createProfile('user-123', profileInput)).resolves.toEqual({
      uid: 'user-123',
      created: false,
    })
    expect(mocks.patch).toHaveBeenCalledWith('/api/auth/me', {
      firstName: 'Ada',
      lastName: 'Ojo',
      country: 'NG',
      phone: '+2348031234567',
      name: 'Ada Ojo',
    })
  })

  it('reads the customer profile from the backend response data', async () => {
    const profile = { firstName: 'Ada', country: 'NG' }
    mocks.get.mockResolvedValue({ data: profile })

    await expect(getProfile('user-123')).resolves.toBe(profile)
    expect(mocks.get).toHaveBeenCalledWith('/api/customer/me')
  })

  it('updates only editable fields through the authenticated API', async () => {
    await updateProfile('user-123', {
      email: 'ignored@example.com',
      firstName: 'Ada',
      country: 'CA',
    })

    expect(mocks.patch).toHaveBeenCalledWith('/api/auth/me', {
      firstName: 'Ada',
      country: 'CA',
      countryCode: '+1',
    })
  })

  it('rejects missing account IDs and empty updates without making requests', async () => {
    await expect(getProfile('')).rejects.toThrow('A signed-in account is required.')
    await expect(updateProfile('user-123', { email: 'changed@example.com' }))
      .rejects.toThrow('No editable profile fields were provided.')
    expect(mocks.get).not.toHaveBeenCalled()
    expect(mocks.patch).not.toHaveBeenCalled()
  })
})
