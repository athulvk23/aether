#!/usr/bin/env node
/**
 * Incremental Android bundle sync for AETHER:
 * Rebuilds the Vite mobile bundle into `dist-mobile-inc`, updates `dist/` and
 * `android/app/src/main/assets/public/` without deleting or re-copying the 13,108
 * already-staged `exercise-media` assets (falls back to full staging if missing),
 * and runs OpenGym's strict `check-season-clock` + `check-mobile-bundle` verifiers.
 */
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const incDir = join(frontendDir, 'dist-mobile-inc')
const distDir = join(frontendDir, 'dist')
const androidPublicDir = join(frontendDir, 'android', 'app', 'src', 'main', 'assets', 'public')

const run = (cmd, env = {}) => {
  console.log(`> ${cmd}`)
  execSync(cmd, {
    cwd: frontendDir,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  })
}

rmSync(incDir, { recursive: true, force: true })
run('npx vite build --outDir dist-mobile-inc', { VITE_MOBILE: '1' })

function syncBuildIntoTarget(targetDir) {
  mkdirSync(targetDir, { recursive: true })
  const targetAssets = join(targetDir, 'assets')
  rmSync(targetAssets, { recursive: true, force: true })

  for (const entry of readdirSync(incDir)) {
    if (entry === 'exercise-media') continue
    cpSync(join(incDir, entry), join(targetDir, entry), { recursive: true, force: true })
  }
}

syncBuildIntoTarget(distDir)
syncBuildIntoTarget(androidPublicDir)
rmSync(incDir, { recursive: true, force: true })

const hasMedia = dir =>
  existsSync(join(dir, 'exercise-media', 'still')) && existsSync(join(dir, 'exercise-media', 'clip'))

if (!hasMedia(distDir)) {
  run('node ../scripts/catalogue/stage-media.mjs dist')
}
if (!hasMedia(androidPublicDir)) {
  cpSync(join(distDir, 'exercise-media'), join(androidPublicDir, 'exercise-media'), {
    recursive: true,
    force: true,
  })
}

run('node scripts/check-season-clock.mjs dist')
run('node scripts/check-mobile-bundle.mjs')
console.log('Incremental AETHER Android web bundle synced and verified.')
