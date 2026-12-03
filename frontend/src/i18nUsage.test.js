import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import i18n from './i18n'

// A translation key that does not exist does not fail loudly. The component
// renders the key itself, so a customer sees "checkout.noOrderFound" on the
// page instead of a message. This suite reads every source file, collects
// the literal keys passed to the translation function, and fails when any of
// them does not resolve in the catalogue.
const sourceRoot = join(globalThis.process?.cwd() ?? '.', 'src')

function sourceFiles(directory) {
  const found = []
  for (const name of readdirSync(directory)) {
    const full = join(directory, name)
    if (statSync(full).isDirectory()) {
      if (name === 'node_modules') continue
      found.push(...sourceFiles(full))
    } else if (/\.(jsx?|tsx?)$/.test(name) && !/\.test\.(jsx?|tsx?)$/.test(name)) {
      found.push(full)
    }
  }
  return found
}

const literalKey = /\bt\(\s*['"]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)['"]/g

function collectKeys() {
  const found = []
  for (const file of sourceFiles(sourceRoot)) {
    const source = readFileSync(file, 'utf8')
    let match
    literalKey.lastIndex = 0
    while ((match = literalKey.exec(source)) !== null) {
      found.push({ file: relative(sourceRoot, file), key: match[1] })
    }
  }
  return found
}

describe('translation key usage', () => {
  const translate = i18n.getFixedT('en')
  const used = collectKeys()

  it('collects literal translation keys from the source', () => {
    expect(used.length).toBeGreaterThan(50)
  })

  it('resolves every literal translation key used in the source', () => {
    const unresolved = used
      .filter(({ key }) => translate(key) === key)
      .map(({ file, key }) => `${file}: ${key}`)

    expect(unresolved).toEqual([])
  })

  it('resolves every literal translation key in the French locale too', () => {
    const translateFrench = i18n.getFixedT('fr')
    const unresolved = used
      .filter(({ key }) => translateFrench(key) === key)
      .map(({ file, key }) => `${file}: ${key}`)

    expect(unresolved).toEqual([])
  })
})
