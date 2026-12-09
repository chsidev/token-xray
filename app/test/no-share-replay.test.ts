import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

type MainActivity = { contents: string; language: string; path: string }
type ModConfig = {
  modResults?: MainActivity
  mods?: { android?: { mainActivity?: (config: Record<string, unknown>) => Promise<{ modResults: MainActivity }> } }
  name: string
  slug: string
}
type NoShareReplayPlugin = ((config: ModConfig) => ModConfig) & { addRestoreGuard: (contents: string) => string }

const require = createRequire(import.meta.url)
const withNoShareReplay = require('../plugins/with-no-share-replay') as NoShareReplayPlugin

type AppJson = { expo: { plugins: (string | [string, unknown])[] } }
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as AppJson

// MainActivity.kt as `expo prebuild` writes it (SDK 58), trimmed to what the plugin touches.
const MAIN_ACTIVITY = [
  'package com.chsidev.tokenxray',
  'import expo.modules.splashscreen.SplashScreenManager',
  '',
  'import android.os.Build',
  'import android.os.Bundle',
  '',
  'class MainActivity : ReactActivity() {',
  '  override fun onCreate(savedInstanceState: Bundle?) {',
  '    SplashScreenManager.registerOnActivity(this)',
  '    super.onCreate(null)',
  '  }',
  '}',
  '',
].join('\n')

describe('no share replay after process death', () => {
  it('drops the share a restored activity still carries, before React Native starts and reads it', () => {
    const out = withNoShareReplay.addRestoreGuard(MAIN_ACTIVITY)
    const guard = out.indexOf('if (savedInstanceState != null && intent?.type != null)')
    expect(guard).toBeGreaterThan(-1)
    expect(guard).toBeLessThan(out.indexOf('super.onCreate(null)'))
    expect(out).toContain('intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)')
    expect(out).toContain('import android.content.Intent')
  })

  it('leaves a fresh launch alone: only a restored activity (one with saved state) is changed', () => {
    const out = withNoShareReplay.addRestoreGuard(MAIN_ACTIVITY)
    expect(out).toContain('savedInstanceState != null')
    expect(
      out
        .replace(/\n {4}\/\/ with-no-share-replay[\s\S]*?\n {4}}\n/, '\n')
        .replace('import android.content.Intent\n', ''),
    ).toBe(MAIN_ACTIVITY)
  })

  it('adds the guard once, however often prebuild runs it', () => {
    const once = withNoShareReplay.addRestoreGuard(MAIN_ACTIVITY)
    expect(withNoShareReplay.addRestoreGuard(once)).toBe(once)
  })

  it("fails the build loudly if Expo's template no longer has the line it hooks into", () => {
    expect(() =>
      withNoShareReplay.addRestoreGuard(MAIN_ACTIVITY.replace('super.onCreate(null)', 'super.onCreate(x)')),
    ).toThrow(/super\.onCreate\(null\)/)
  })

  it('writes it into MainActivity when prebuild runs the plugin', async () => {
    const config = withNoShareReplay({ name: 'Token X-ray', slug: 'token-xray' })
    const mod = config.mods?.android?.mainActivity
    expect(mod).toBeTypeOf('function')
    const result = await mod?.({
      modRequest: { introspect: false, modName: 'mainActivity', platform: 'android', projectRoot: '.' },
      modResults: { contents: MAIN_ACTIVITY, language: 'kt', path: 'MainActivity.kt' },
      name: config.name,
      slug: config.slug,
    })
    expect(result?.modResults.contents).toBe(withNoShareReplay.addRestoreGuard(MAIN_ACTIVITY))
  })

  it('is one of the plugins app.json runs at prebuild', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-no-share-replay')
  })
})
