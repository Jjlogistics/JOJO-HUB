import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildProfileDocument,
  createProfile,
  pickEditableProfileFields,
  updateProfile,
} from './profileService'

const firestore = vi.hoisted(() => ({
  doc: vi.fn(() => ({ path: 'users/{uid}' })),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  serverTimestamp: vi.fn(() => 'SERVER_TIMESTAMP'),
}))

vi.mock('firebase/firestore', () => firestore)

vi.mock('./firebase', () => ({
  db: { projectId: 'test-project' },
  isConfigured: true,
}))

const signInDetails = {
  firstName: 'Ada',
  lastName: 'Ojo',
  email: 'ada@example.com',
  country: 'NG',
  phone: '08031234567',
}

beforeEach(() => {
  firestore.getDoc.mockReset()
  firestore.setDoc.mockReset()
  firestore.updateDoc.mockReset()
  firestore.doc.mockClear()
  firestore.serverTimestamp.mockClear()
})

describe('profile document shape', () => {
  it('builds the full profile document with E.164 phone and country code', () => {
    const profile = buildProfileDocument({
      uid: 'user-123',
      firstName: '  Ada  ',
      lastName: 'Ojo',
      email: 'ada@example.com',
      country: 'NG',
      phone: '08031234567',
      preferredCurrency: 'NGN',
    })

    expect(profile).toEqual({
      uid: 'user-123',
      firstName: 'Ada',
      lastName: 'Ojo',
      email: 'ada@example.com',
      country: 'NG',
      countryCode: '+234',
      phone: '+2348031234567',
      preferredCurrency: 'NGN',
      updatedAt: 'SERVER_TIMESTAMP',
    })
  })

  it('uses exactly the field names the security rules allow', () => {
    const profile = buildProfileDocument({
      uid: 'user-123',
      ...signInDetails,
    })

    // The path resolves from the frontend root (vitest cwd).
    const rules = readFileSync('firestore.rules', 'utf8')
    const keyList = rules.match(
      /function isValidProfile\(\) \{\s*return request\.resource\.data\.keys\(\)\.hasOnly\(\[(.*?)\]\)/s,
    )
    expect(keyList).not.toBeNull()

    const allowedKeys = keyList[1]
      .split(',')
      .map((key) => key.trim().replace(/'/g, ''))

    // The creation document is the service document plus createdAt.
    expect([...Object.keys(profile), 'createdAt'].sort()).toEqual(
      [...allowedKeys].sort(),
    )
  })
})

describe('editable field selection', () => {
  it('only picks editable fields, never immutable ones', () => {
    const picked = pickEditableProfileFields({
      uid: 'user-123',
      email: 'changed@example.com',
      firstName: 'Ada',
      lastName: 'Ojo',
      country: 'NG',
      countryCode: '+234',
      phone: '+2348031234567',
      preferredCurrency: 'NGN',
      createdAt: 'ORIGINAL',
      updatedAt: 'NEW',
    })

    expect(Object.keys(picked).sort()).toEqual([
      'country',
      'firstName',
      'lastName',
      'phone',
      'preferredCurrency',
    ])
  })
})

describe('createProfile', () => {
  it('creates the profile with the creation timestamp when it does not exist', async () => {
    firestore.getDoc.mockResolvedValue({ exists: () => false })

    const result = await createProfile('user-123', signInDetails)

    expect(result).toEqual({ uid: 'user-123', created: true })
    expect(firestore.setDoc).toHaveBeenCalledTimes(1)
    expect(firestore.updateDoc).not.toHaveBeenCalled()

    const [, data, options] = firestore.setDoc.mock.calls[0]
    expect(data.uid).toBe('user-123')
    expect(data.firstName).toBe('Ada')
    expect(data.email).toBe('ada@example.com')
    expect(data.createdAt).toBe('SERVER_TIMESTAMP')
    expect(options).toEqual({ merge: true })
  })

  it('merges editable fields without the creation timestamp on retry', async () => {
    firestore.getDoc.mockResolvedValue({ exists: () => true })

    const result = await createProfile('user-123', signInDetails)

    expect(result).toEqual({ uid: 'user-123', created: false })
    expect(firestore.setDoc).not.toHaveBeenCalled()
    expect(firestore.updateDoc).toHaveBeenCalledTimes(1)

    const [, data] = firestore.updateDoc.mock.calls[0]
    expect(data.createdAt).toBeUndefined()
  })

  it('rejects an empty UID before writing', async () => {
    await expect(createProfile('', signInDetails)).rejects.toMatchObject({
      code: 'firestore/no-user',
    })
    expect(firestore.setDoc).not.toHaveBeenCalled()
  })
})

describe('updateProfile', () => {
  it('writes only editable fields, country code and the update timestamp', async () => {
    firestore.updateDoc.mockResolvedValue(undefined)

    await updateProfile('user-123', {
      firstName: 'Ada',
      country: 'US',
    })

    expect(firestore.updateDoc).toHaveBeenCalledTimes(1)

    const [, data] = firestore.updateDoc.mock.calls[0]
    expect(data).toEqual({
      firstName: 'Ada',
      country: 'US',
      countryCode: '+1',
      updatedAt: 'SERVER_TIMESTAMP',
    })
    // Immutable fields are never sent to Firestore.
    expect(data).not.toHaveProperty('email')
    expect(data).not.toHaveProperty('uid')
    expect(data).not.toHaveProperty('createdAt')
  })

  it('derives the country code from the selected country', async () => {
    firestore.updateDoc.mockResolvedValue(undefined)

    await updateProfile('user-123', { country: 'CA' })

    const [, data] = firestore.updateDoc.mock.calls[0]
    expect(data.country).toBe('CA')
    expect(data.countryCode).toBe('+1')
  })

  it('does not send a country code when the country is unchanged', async () => {
    firestore.updateDoc.mockResolvedValue(undefined)

    await updateProfile('user-123', { firstName: 'Ada' })

    const [, data] = firestore.updateDoc.mock.calls[0]
    expect(data).not.toHaveProperty('countryCode')
  })

  it('rejects updates that contain no editable fields', async () => {
    await expect(
      updateProfile('user-123', { email: 'changed@example.com' }),
    ).rejects.toMatchObject({ code: 'firestore/validation' })
    expect(firestore.updateDoc).not.toHaveBeenCalled()
  })

  it('rejects an empty UID before writing', async () => {
    await expect(updateProfile('', { firstName: 'Ada' })).rejects.toMatchObject({
      code: 'firestore/no-user',
    })
    expect(firestore.updateDoc).not.toHaveBeenCalled()
  })
})
