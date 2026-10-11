import { describe, expect, it } from 'vitest'
import { serializeStructuredData } from './structuredData'

describe('serializeStructuredData', () => {
  it('prevents embedded text from terminating a JSON-LD script element', () => {
    const value = { description: '</script><script>alert("xss")</script>' }
    const serialized = serializeStructuredData(value)

    expect(serialized).not.toContain('<')
    expect(JSON.parse(serialized)).toEqual(value)
  })

  it('escapes ampersands and JavaScript line separators without changing JSON data', () => {
    const value = { text: 'A & B\u2028C\u2029D' }
    const serialized = serializeStructuredData(value)

    expect(serialized).not.toContain('&')
    expect(serialized).not.toContain('\u2028')
    expect(serialized).not.toContain('\u2029')
    expect(JSON.parse(serialized)).toEqual(value)
  })
})
