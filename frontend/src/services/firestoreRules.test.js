import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The Firestore security rules live in the repository at
// frontend/firestore.rules. These are static conformance
// checks against that file: they verify the required
// protections exist in the rules source. They do NOT
// execute the rules against a Firestore emulator (none is
// available in this environment) and do NOT verify the
// rules currently deployed to Firebase.
// The path resolves from the frontend root (vitest cwd).
const rules = readFileSync('firestore.rules', 'utf8')

const normalized = rules.replace(/\s+/g, ' ').trim()

describe('Firestore security rules', () => {
  it('uses rules version 2', () => {
    expect(rules.trim()).toMatch(/^rules_version = '2';/)
  })

  it('restricts profile and address reads to the authenticated owner', () => {
    expect(normalized).toContain('function isSignedIn()')
    expect(normalized).toContain(
      'function isOwner(uid) { return isSignedIn() && request.auth.uid == uid; }',
    )
    expect(normalized.match(/allow read: if isOwner\(uid\);/g)).toHaveLength(2)
  })

  it('validates the profile UID and required fields on creation', () => {
    expect(normalized).toContain(
      'allow create: if isOwner(uid) && isValidProfile();',
    )
    expect(normalized).toContain(
      'request.resource.data.uid == request.auth.uid',
    )
    expect(normalized).toMatch(
      /request\.resource\.data\.email\.matches\('/,
    )
    expect(normalized).toContain(
      "request.resource.data.email.matches('[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]{2,}')",
    )
    expect(normalized).toContain(
      'request.resource.data.firstName.size() > 0',
    )
    expect(normalized).toContain(
      'request.resource.data.firstName.size() <= 100',
    )
    expect(normalized).toContain(
      'request.resource.data.createdAt is timestamp',
    )
    expect(normalized).toContain(
      'request.resource.data.updatedAt is timestamp',
    )
  })

  it('prevents profile updates from changing uid, email or createdAt', () => {
    expect(normalized).toContain(
      'request.resource.data.uid == resource.data.uid',
    )
    expect(normalized).toContain(
      'request.resource.data.email == resource.data.email',
    )
    expect(normalized).toContain(
      'request.resource.data.createdAt == resource.data.createdAt',
    )
  })

  it('allows profile updates only for the editable fields', () => {
    // The update rule restricts changed keys to the editable set.
    expect(normalized).toContain(
      'request.resource.data.diff(resource.data).affectedKeys().hasOnly(getEditableProfileFields())',
    )

    // The editable set contains exactly the updatable fields.
    const functionMatch = normalized.match(
      /function getEditableProfileFields\(\) \{ return \[(.*?)\]; \}/,
    )
    expect(functionMatch).not.toBeNull()
    const fields = functionMatch[1]
      .split(',')
      .map((field) => field.trim().replace(/'/g, ''))
    expect(fields).toEqual([
      'firstName',
      'lastName',
      'country',
      'countryCode',
      'phone',
      'preferredCurrency',
      'updatedAt',
    ])
  })

  it('never allows profile deletion', () => {
    expect(normalized).toContain('allow delete: if false;')
  })

  it('keeps saved-address permissions owner-only and compatible', () => {
    expect(normalized).toContain('match /addresses/{addressId} {')
    expect(normalized).toContain(
      'allow create: if isOwner(uid) && isValidAddress();',
    )

    const updateMatch = normalized.match(
      /allow update: if isOwner\(uid\) && isValidAddress\(\)(.*?);/,
    )
    expect(updateMatch).not.toBeNull()
    expect(updateMatch[1]).toContain(
      'request.resource.data.createdAt == resource.data.createdAt',
    )

    expect(normalized).toMatch(
      /match \/addresses\/\{addressId\} \{.*?allow delete: if isOwner\(uid\);/,
    )
  })

  it('does not grant public, wildcard, or unconditional access', () => {
    expect(normalized).not.toMatch(/allow read, write: if (?!false;)/)
    expect(normalized).not.toContain('match /{document=**}')
    expect(normalized).not.toContain('allow read: if true')
    expect(normalized).not.toContain('allow write: if true')
    expect(normalized).not.toContain('allow create: if true')
    expect(normalized).not.toContain('allow update: if true')
    expect(normalized).not.toContain('allow delete: if true')
  })

  it('limits direct product reads to public records and denies every product write', () => {
    expect(normalized).toContain('allow create, update, delete: if false;')
    expect(normalized).toContain('allow get, list: if isPublicProduct(resource.data);')
    expect(normalized).toContain("data.status == 'published'")
    expect(normalized).toContain("data.priceVerification.status == 'verified'")
    expect(normalized).toContain("data.availability.status == 'verified'")
  })
})
