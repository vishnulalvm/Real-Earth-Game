import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

/** What the tests put into the world goes into an empty folder of its own, never into the world of the owner. Only the main program starts the server, its helpers read this file too. */
const things = process.env.TEST_WORKER_INDEX === undefined ? mkdtempSync(join(tmpdir(), 'real-earth-tests-')) : ''

/** The finished page from our own server, in the installed Chrome with the graphics card. One at a time: this computer is small, and the tests measure. */
export default defineConfig({
  testDir: 'tests', testMatch: '**/*.spec.ts', workers: 1, timeout: 60_000, reporter: 'line', outputDir: 'test-results',
  use: { baseURL: 'http://localhost:8799', channel: 'chrome', viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-angle=metal', '--ignore-gpu-blocklist'] } },
  webServer: { command: 'node server/main.mjs', env: { PORT: '8799', /* never the real key: the tests play Mapbox themselves */ MAPBOX_TOKEN: 'pk.only.test', THINGS: things }, url: 'http://localhost:8799/api/world', reuseExistingServer: false },
})
