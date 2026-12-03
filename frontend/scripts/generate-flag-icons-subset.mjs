import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkgCss = readFileSync(resolve(root, 'node_modules/flag-icons/css/flag-icons.css'), 'utf8')

const baseRules = `/* Subset of flag-icons (https://github.com/lipis/flag-icons) generated for the
   countries JOJO HUB ships in src/data/countries.js.
   4x3 resolution only: the app never uses the 1x1 (.fis) variant.
   Keep in sync with src/data/countries.js — covered by flag-icons-subset.test.js. */

.fib, .fi {
  background-size: contain;
  background-position: 50%;
  background-repeat: no-repeat;
}

.fi {
  position: relative;
  display: inline-block;
  width: 1.333333em;
  line-height: 1em;
}
.fi:before {
  content: " ";
}
`

const { countries } = await import(pathToFileURL(resolve(root, 'src/data/countries.js')).href)
const codes = countries.map((country) => String(country.code).toLowerCase())

const missing = codes.filter((code) => !existsSync(resolve(root, `node_modules/flag-icons/flags/4x3/${code}.svg`)))
if (missing.length > 0) {
  console.error('No flag-icons 4x3 flag for:', missing.join(', '))
  process.exit(1)
}

const rules = codes
  .map((code) => `.fi-${code} {\n  background-image: url(../../../node_modules/flag-icons/flags/4x3/${code}.svg);\n}`)
  .join('\n\n')

const outDir = resolve(root, 'src/styles/vendor')
mkdirSync(outDir, { recursive: true })
writeFileSync(resolve(outDir, 'flag-icons-subset.css'), `${baseRules}\n\n${rules}\n`)
console.log(`Generated subset with ${codes.length} country flags`)
