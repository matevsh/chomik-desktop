import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const sourceDir = process.argv[2]
const outputDir = process.argv[3]

if (!sourceDir) {
  throw new Error('Usage: pnpm assets:build -- <source-directory> [output-directory]')
}

const toolsDir = dirname(fileURLToPath(import.meta.url))
const assetsDir = outputDir ?? join(process.cwd(), 'public', 'assets', 'hamster')

run(join(toolsDir, 'build-hamster-spritesheets.mjs'), sourceDir, assetsDir)
run(join(toolsDir, 'annotate-content-bounds.mjs'), assetsDir)

function run(script, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' })

  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
