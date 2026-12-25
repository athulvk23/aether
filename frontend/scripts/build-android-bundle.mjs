#!/usr/bin/env node
import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const run = (cmd, env = {}) => {
  console.log(`\n> ${cmd}`)
  execSync(cmd, {
    cwd: frontendDir,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  })
}

run('node scripts/generate-aether-icons.mjs')
run('npx vite build', { VITE_MOBILE: '1' })
run('node scripts/check-season-clock.mjs dist')
run('node ../scripts/catalogue/stage-media.mjs dist')
run('npx cap sync android')
run('node scripts/check-mobile-bundle.mjs')
console.log('\nAETHER Android web bundle + exercise media staged and synced successfully.')
