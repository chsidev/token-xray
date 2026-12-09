import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

type ModConfig = {
  mods?: { android?: { dangerous?: (config: Record<string, unknown>) => Promise<unknown> } }
  name: string
  slug: string
}
type KeepRulesPlugin = ((config: ModConfig) => ModConfig) & { addReleaseKeepRules: (contents: string) => string }

const require = createRequire(import.meta.url)
const withReleaseKeepRules = require('../plugins/with-release-keep-rules') as KeepRulesPlugin

type AppJson = { expo: { plugins: (string | [string, unknown])[] } }
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as AppJson

// The generated android/app/proguard-rules.pro, as `expo prebuild` writes it.
const TEMPLATE = [
  '# Add project specific ProGuard rules here.',
  '',
  '# react-native-reanimated',
  '-keep class com.swmansion.reanimated.** { *; }',
  '-keep class com.facebook.react.turbomodule.** { *; }',
  '',
  '# Add any project specific keep options here:',
  '',
].join('\n')

// WorkManager (expo-background-task) opens its Room database by calling WorkDatabase_Impl's no-argument
// constructor by reflection. Without this, R8 full mode drops it and the release app dies at startup.
const ROOM_CONSTRUCTORS = '-keep class * extends androidx.room.RoomDatabase { <init>(); }'

describe('release keep rules', () => {
  let dir: string | null = null
  afterEach(() => {
    if (dir) {
      rmSync(dir, { force: true, recursive: true })
      dir = null
    }
  })

  it("keeps every Room database's no-argument constructor, which WorkManager needs at startup", () => {
    expect(withReleaseKeepRules.addReleaseKeepRules(TEMPLATE)).toContain(ROOM_CONSTRUCTORS)
  })

  it("keeps the template's own rules, in order, ahead of ours", () => {
    const out = withReleaseKeepRules.addReleaseKeepRules(TEMPLATE)
    expect(out.startsWith(TEMPLATE.trimEnd())).toBe(true)
    expect(out.endsWith('\n')).toBe(true)
  })

  it('adds the rules once, however often prebuild runs it', () => {
    const once = withReleaseKeepRules.addReleaseKeepRules(TEMPLATE)
    expect(withReleaseKeepRules.addReleaseKeepRules(once)).toBe(once)
    expect(once.split(ROOM_CONSTRUCTORS)).toHaveLength(2)
  })

  it('writes them into android/app/proguard-rules.pro when prebuild runs the plugin', async () => {
    dir = mkdtempSync(join(tmpdir(), 'keep-rules-'))
    const file = join(dir, 'app', 'proguard-rules.pro')
    mkdirSync(join(dir, 'app'))
    writeFileSync(file, TEMPLATE)

    const config = withReleaseKeepRules({ name: 'Token X-ray', slug: 'token-xray' })
    const mod = config.mods?.android?.dangerous
    expect(mod).toBeTypeOf('function')
    await mod?.({
      modRequest: {
        introspect: false,
        modName: 'dangerous',
        platform: 'android',
        platformProjectRoot: dir,
        projectRoot: dir,
      },
      name: config.name,
      slug: config.slug,
    })

    expect(readFileSync(file, 'utf8')).toBe(withReleaseKeepRules.addReleaseKeepRules(TEMPLATE))
  })

  it('is one of the plugins app.json runs at prebuild', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-release-keep-rules')
  })
})
