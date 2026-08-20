import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// This machine's Playwright browser cache is read-only and holds a build newer
// than the one this Playwright version would fetch, so reuse what is there
// rather than failing on a download. Falls back to Playwright's own resolution
// (and PLAYWRIGHT_CHROMIUM_PATH overrides both).
// The staged browser libraries this machine keeps outside the system paths.
function browserLibs() {
  const dir = join(homedir(), '.local', 'browser-libs', 'usr', 'lib', 'x86_64-linux-gnu')
  if (!existsSync(dir)) return undefined
  return [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
}

function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_PATH) return process.env.PLAYWRIGHT_CHROMIUM_PATH

  const cache = join(homedir(), '.cache', 'ms-playwright')
  if (!existsSync(cache)) return undefined

  const builds = readdirSync(cache)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))

  for (const build of builds) {
    const binary = join(cache, build, 'chrome-linux64', 'chrome')
    if (existsSync(binary)) return binary
  }
  return undefined
}

// Chromium writes crash-handler state under the user's config dir, which is
// read-only here; without somewhere writable it aborts on launch.
function writableProfileDirs() {
  const root = join(tmpdir(), 'arttinder-browser-profile')
  const config = join(root, 'config')
  const cache = join(root, 'cache')
  mkdirSync(config, { recursive: true })
  mkdirSync(cache, { recursive: true })
  return { XDG_CONFIG_HOME: config, XDG_CACHE_HOME: cache, HOME: root }
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 20_000,
  expect: { timeout: 7_000 },

  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: findChromium(),
      env: {
        ...process.env,
        ...writableProfileDirs(),
        LD_LIBRARY_PATH: browserLibs() ?? '',
      },
    },
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
