import { beforeEach, describe, expect, it } from 'vitest'
import { loadWishlist, saveWishlist } from './appService'

const WISHLIST_STORAGE_KEY = 'jojohub.wishlist'

describe('wishlist persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('saves and loads wishlist product ids', () => {
    saveWishlist(['classic-rose-bouquet', 'giant-teddy-bear'])

    expect(loadWishlist()).toEqual(['classic-rose-bouquet', 'giant-teddy-bear'])
  })

  it('returns an empty array when nothing is saved', () => {
    expect(loadWishlist()).toEqual([])
  })

  it('returns an empty array for corrupted saved data', () => {
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, 'not-valid-json')

    expect(loadWishlist()).toEqual([])
  })

  it('replaces the previously saved wishlist', () => {
    saveWishlist(['classic-rose-bouquet'])
    saveWishlist(['giant-teddy-bear'])

    expect(loadWishlist()).toEqual(['giant-teddy-bear'])
  })
})
