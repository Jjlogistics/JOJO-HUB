import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Regression guard for the Phase 24.11 mobile CLS fix.
//
// Root cause: inside `@media (max-width: 768px)` the `.hero-visual` rule used
// `place-items: center` (which sets `justify-items: center`) without a definite
// width. The grid container therefore shrink-wrapped to its child image, which
// is 0x0 until the SVG loads, so `aspect-ratio` could not reserve vertical
// space. When the image loaded, `.hero-content` (and everything below it) was
// pushed down by the image height, producing the 0.219-0.248 mobile CLS.
//
// The fix gives `.hero-visual` a definite `width: 100%` in that media block so
// `aspect-ratio` reserves the correct height before the image arrives. This
// test fails if that declaration is removed or the rule is otherwise broken.

const css = readFileSync(
  resolve(globalThis.process.cwd(), 'src/styles/components/hero.css'),
  'utf8',
)

function extractMediaBlock(source, query) {
  const start = source.indexOf(query)
  if (start === -1) return null
  const open = source.indexOf('{', start)
  if (open === -1) return null
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1
    else if (source[i] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(open + 1, i)
    }
  }
  return null
}

function extractRule(block, selector) {
  if (!block) return null
  const idx = block.indexOf(selector)
  if (idx === -1) return null
  const open = block.indexOf('{', idx)
  if (open === -1) return null
  let depth = 0
  for (let i = open; i < block.length; i += 1) {
    if (block[i] === '{') depth += 1
    else if (block[i] === '}') {
      depth -= 1
      if (depth === 0) return block.slice(open + 1, i)
    }
  }
  return null
}

describe('hero.css mobile layout-shift regression', () => {
  const mobileBlock = extractMediaBlock(css, '@media (max-width: 768px)')

  it('has a max-width:768px media block', () => {
    expect(mobileBlock).toBeTruthy()
  })

  it('gives .hero-visual a definite width so aspect-ratio reserves space before image load', () => {
    const rule = extractRule(mobileBlock, '.hero-visual')
    expect(rule).toBeTruthy()
    // A definite width is required; `width: 100%` makes the grid container fill
    // the column instead of shrink-wrapping to the not-yet-loaded image.
    expect(rule).toMatch(/width:\s*100%/)
  })

  it('keeps the aspect-ratio that reserves the hero image box on mobile', () => {
    const rule = extractRule(mobileBlock, '.hero-visual')
    expect(rule).toMatch(/aspect-ratio:\s*400\s*\/\s*500/)
  })
})