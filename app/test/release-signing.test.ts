import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

type BuildGradle = { contents: string; language: string; path: string }
type ModConfig = {
  modResults?: BuildGradle
  mods?: { android?: { appBuildGradle?: (config: Record<string, unknown>) => Promise<{ modResults: BuildGradle }> } }
  name: string
  slug: string
}
type ReleaseSigningPlugin = ((config: ModConfig) => ModConfig) & { addReleaseSigning: (contents: string) => string }

const require = createRequire(import.meta.url)
const withReleaseSigning = require('../plugins/with-release-signing') as ReleaseSigningPlugin

type AppJson = { expo: { plugins: (string | [string, unknown])[] } }
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as AppJson

// android/app/build.gradle as `expo prebuild` writes it (SDK 58), trimmed to what the plugin touches.
const TEMPLATE = [
  'apply plugin: "com.android.application"',
  '',
  "def jscFlavor = 'io.github.react-native-community:jsc-android:2026004.+'",
  '',
  'android {',
  "    namespace 'com.chsidev.tokenxray'",
  '    signingConfigs {',
  '        debug {',
  "            storeFile file('debug.keystore')",
  "            storePassword 'android'",
  "            keyAlias 'androiddebugkey'",
  "            keyPassword 'android'",
  '        }',
  '    }',
  '    buildTypes {',
  '        debug {',
  '            signingConfig signingConfigs.debug',
  '        }',
  '        release {',
  '            // Caution! In production, you need to generate your own keystore file.',
  '            // see https://reactnative.dev/docs/signed-apk-android.',
  '            signingConfig signingConfigs.debug',
  "            def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'false'",
  '            shrinkResources enableShrinkResources.toBoolean()',
  '        }',
  '    }',
  '}',
  '',
].join('\n')

// The owner keeps these in ~/.gradle/gradle.properties; the repo never holds them.
const PROPERTIES = [
  'TOKENXRAY_UPLOAD_STORE_FILE',
  'TOKENXRAY_UPLOAD_STORE_PASSWORD',
  'TOKENXRAY_UPLOAD_KEY_ALIAS',
  'TOKENXRAY_UPLOAD_KEY_PASSWORD',
]

/** The text between `<name> {` (first one after `from`) and its closing brace, braces balanced. */
function block(contents: string, name: string, from = 0): string {
  const open = contents.indexOf(`${name} {`, from)
  expect(open, `${name} {`).toBeGreaterThan(-1)
  let depth = 0
  for (let i = contents.indexOf('{', open); i < contents.length; i++) {
    depth += contents[i] === '{' ? 1 : contents[i] === '}' ? -1 : 0
    if (depth === 0) {
      return contents.slice(open, i + 1)
    }
  }
  throw new Error(`unbalanced ${name} block`)
}

const signed = () => withReleaseSigning.addReleaseSigning(TEMPLATE)
const buildTypes = (contents: string) => block(contents, 'buildTypes')
const releaseBuildType = (contents: string) => block(buildTypes(contents), 'release')
const debugBuildType = (contents: string) => block(buildTypes(contents), 'debug')
const releaseSigningConfig = (contents: string) => block(block(contents, 'signingConfigs'), 'release')

describe('release signing with the upload key', () => {
  it('adds a release signing config read from the four TOKENXRAY_UPLOAD_* Gradle properties', () => {
    const release = releaseSigningConfig(signed())
    expect(release).toContain('storeFile file(uploadKey.TOKENXRAY_UPLOAD_STORE_FILE)')
    expect(release).toContain('storePassword uploadKey.TOKENXRAY_UPLOAD_STORE_PASSWORD')
    expect(release).toContain('keyAlias uploadKey.TOKENXRAY_UPLOAD_KEY_ALIAS')
    expect(release).toContain('keyPassword uploadKey.TOKENXRAY_UPLOAD_KEY_PASSWORD')
    for (const property of PROPERTIES) {
      expect(signed()).toContain(`${property}: findProperty('${property}')`)
    }
  })

  it('signs release builds with it when all four properties are set, and with the debug key only when none is', () => {
    const out = signed()
    // The config exists only when every property is present: a missing store file would fail every build.
    const guard = /if \((\w+)\) \{\s*release \{/.exec(block(out, 'signingConfigs'))
    expect(guard).not.toBeNull()
    const flag = guard?.[1] ?? ''
    const missing = new RegExp(`def ${flag} = (\\w+)\\.isEmpty\\(\\)`).exec(out)?.[1] ?? ''
    expect(out).toContain(`def ${missing} = uploadKey.findAll { name, value -> !value }.keySet()`)
    expect(releaseBuildType(out)).toContain(`signingConfig ${flag} ? signingConfigs.release : signingConfigs.debug`)
    expect(releaseBuildType(out)).not.toMatch(/signingConfig signingConfigs\.debug\n/)
  })

  it('stops the build when only some properties are set, rather than sign a release with the public debug key', () => {
    const out = signed()
    // A partial or misspelled set must never fall back to the template's debug.keystore, which anyone has.
    const missing = /def (\w+) = uploadKey\.findAll \{ name, value -> !value \}\.keySet\(\)/.exec(out)?.[1] ?? ''
    expect(missing).not.toBe('')
    const stop = new RegExp(
      `if \\(${missing} && ${missing}\\.size\\(\\) < uploadKey\\.size\\(\\)\\) \\{\\s*throw new GradleException\\(`,
    )
    expect(out).toMatch(stop)
    // It happens while Gradle reads the build script, before any task can sign anything.
    expect(out.indexOf('throw new GradleException')).toBeLessThan(out.indexOf('android {'))
  })

  it('names only the missing properties in that error, never a value', () => {
    const throwLine = signed()
      .split('\n')
      .find((line) => line.includes('throw new GradleException'))
    expect(throwLine).toBeDefined()
    // The only thing interpolated is the set of missing property names (the map's keys), joined.
    const interpolated = [...(throwLine ?? '').matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1])
    expect(interpolated).toHaveLength(1)
    expect(interpolated[0]).toMatch(/^\w+\.join\(', '\)$/)
    expect(throwLine).not.toMatch(/uploadKey\.|findProperty|\bvalue\b/)
    expect(throwLine).toContain('TOKENXRAY_UPLOAD_*')
  })

  it('reads the properties before the android block, so both the config and the build type see them', () => {
    const out = signed()
    expect(out.indexOf("findProperty('TOKENXRAY_UPLOAD_STORE_FILE')")).toBeLessThan(out.indexOf('android {'))
  })

  it("leaves the debug key, the debug build type and the release type's other settings as the template has them", () => {
    const out = signed()
    expect(block(block(out, 'signingConfigs'), 'debug')).toBe(block(block(TEMPLATE, 'signingConfigs'), 'debug'))
    expect(debugBuildType(out)).toBe(debugBuildType(TEMPLATE))
    expect(releaseBuildType(out)).toContain('shrinkResources enableShrinkResources.toBoolean()')
  })

  it('never prints or logs anything, so a password cannot reach the build output', () => {
    const addedCode = signed()
      .split('\n')
      .filter((line) => !TEMPLATE.split('\n').includes(line) && !line.trim().startsWith('//'))
      .join('\n')
    expect(addedCode).toContain('uploadKey.TOKENXRAY_UPLOAD_STORE_PASSWORD')
    expect(addedCode).not.toMatch(/print|logger|\.log\(|System\.out|System\.err/)
  })

  it('adds the signing once, however often prebuild runs it', () => {
    const once = signed()
    expect(withReleaseSigning.addReleaseSigning(once)).toBe(once)
    expect(once.split("findProperty('TOKENXRAY_UPLOAD_KEY_PASSWORD')")).toHaveLength(2)
  })

  it.each([
    ['the android block', TEMPLATE.replace('android {', 'android{ // moved')],
    ['the signingConfigs block', TEMPLATE.replace('    signingConfigs {', '    signingConfigs { // moved')],
    [
      "the release build type's debug signing",
      TEMPLATE.replace(
        /(release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig signingConfigs.somethingElse',
      ),
    ],
  ])('fails the build loudly when the template no longer has %s, instead of changing nothing', (_what, template) => {
    expect(template).not.toBe(TEMPLATE)
    expect(() => withReleaseSigning.addReleaseSigning(template)).toThrow(/with-release-signing/)
  })

  it('writes it into android/app/build.gradle when prebuild runs the plugin', async () => {
    const config = withReleaseSigning({ name: 'Token X-ray', slug: 'token-xray' })
    const mod = config.mods?.android?.appBuildGradle
    expect(mod).toBeTypeOf('function')
    const result = await mod?.({
      modRequest: { introspect: false, modName: 'appBuildGradle', platform: 'android', projectRoot: '.' },
      modResults: { contents: TEMPLATE, language: 'groovy', path: 'android/app/build.gradle' },
      name: config.name,
      slug: config.slug,
    })
    expect(result?.modResults.contents).toBe(signed())
  })

  it('refuses a Kotlin build script it does not know how to edit', async () => {
    const config = withReleaseSigning({ name: 'Token X-ray', slug: 'token-xray' })
    await expect(
      config.mods?.android?.appBuildGradle?.({
        modRequest: { introspect: false, modName: 'appBuildGradle', platform: 'android', projectRoot: '.' },
        modResults: { contents: TEMPLATE, language: 'kt', path: 'android/app/build.gradle.kts' },
        name: config.name,
        slug: config.slug,
      }),
    ).rejects.toThrow(/with-release-signing/)
  })

  it('is one of the plugins app.json runs at prebuild', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-release-signing')
  })
})
