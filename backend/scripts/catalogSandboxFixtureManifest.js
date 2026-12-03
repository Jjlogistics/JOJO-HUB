import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const backendDirectory = dirname(dirname(fileURLToPath(import.meta.url)))
export const FIXTURE_MANIFEST_PATH = join(
  backendDirectory,
  '.catalog-sandbox-fixture-manifest.json',
)

export async function writeNewFixtureManifest(manifest) {
  await writeFile(
    FIXTURE_MANIFEST_PATH,
    `${JSON.stringify(manifest, null, 2)}\n`,
    { flag: 'wx' },
  )
}
