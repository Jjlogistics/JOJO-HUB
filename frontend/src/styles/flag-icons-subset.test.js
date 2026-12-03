import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { countries } from '../data/countries'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const subsetCss = readFileSync(
  resolve(projectRoot, 'src/styles/vendor/flag-icons-subset.css'),
  'utf8'
)

describe('flag-icons subset stylesheet', () => {
  it('covers every country shipped in the country list', () => {
    const missing = countries.filter(
      (country) =>
        !subsetCss.includes(`.fi-${String(country.code).toLowerCase()} {`)
    )
    expect(missing.map((country) => country.code)).toEqual([])
  })

  it('only references 4x3 flags that exist in the flag-icons package', () => {
    const urls = [...subsetCss.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1])
    expect(urls.length).toBe(countries.length)
    for (const url of urls) {
      const flagPath = resolve(projectRoot, 'src/styles/vendor', url)
      expect(existsSync(flagPath)).toBe(true)
    }
  })

  it('omits the unused 1x1 (.fis) variant', () => {
    expect(subsetCss).not.toContain('.fi.fis')
    expect(subsetCss).not.toContain('flags/1x1')
  })

  it('keeps the base flag-icon classes', () => {
    expect(subsetCss).toContain('.fi {')
    expect(subsetCss).toContain('.fib, .fi {')
  })
})
