import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

type XmlNode = { $: Record<string, string> }
type Application = XmlNode & { activity?: XmlNode[]; receiver?: XmlNode[]; service?: XmlNode[] }
type AndroidManifest = {
  manifest: { $: Record<string, string>; application?: Application[]; 'uses-permission'?: XmlNode[] }
}
type ModConfig = {
  modResults?: AndroidManifest
  mods?: { android?: { manifest?: (config: Record<string, unknown>) => Promise<{ modResults: AndroidManifest }> } }
  name: string
  slug: string
}
type NoPushPlugin = ((config: ModConfig) => ModConfig) & { removePush: (manifest: AndroidManifest) => AndroidManifest }

const require = createRequire(import.meta.url)
const withNoPush = require('../plugins/with-no-push') as NoPushPlugin
const { XML } = require('expo/config-plugins') as { XML: { parseXMLAsync: (xml: string) => Promise<unknown> } }

type AppJson = { expo: { plugins: (string | [string, unknown])[] } }
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as AppJson

// android/app/src/main/AndroidManifest.xml as `expo prebuild` writes it (SDK 58), trimmed to what the plugin touches.
const TEMPLATE = `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.CAMERA"/>
  <uses-permission android:name="android.permission.INTERNET"/>
  <application android:name=".MainApplication" android:allowBackup="false">
    <activity android:name=".MainActivity" android:exported="true"/>
  </application>
</manifest>`

const parse = async (xml = TEMPLATE) => (await XML.parseXMLAsync(xml)) as AndroidManifest
const named = (nodes: XmlNode[] | undefined, name: string) => (nodes ?? []).filter((n) => n.$['android:name'] === name)
const removed = (nodes: XmlNode[] | undefined) =>
  (nodes ?? []).filter((n) => n.$['tools:node'] === 'remove').map((n) => n.$['android:name'])

// The push (Firebase Cloud Messaging) entry points expo-notifications brings in. The receiver is exported: Google
// Play services can wake the app through it with a push message.
const PUSH_PERMISSION = 'com.google.android.c2dm.permission.RECEIVE'
const PUSH_SERVICES = [
  'expo.modules.notifications.service.ExpoFirebaseMessagingService',
  'com.google.firebase.messaging.FirebaseMessagingService',
]
const PUSH_RECEIVER = 'com.google.firebase.iid.FirebaseInstanceIdReceiver'

describe('no push messaging in the app', () => {
  it('drops the push services, the exported push receiver and the push permission when Gradle merges manifests', async () => {
    const out = withNoPush.removePush(await parse())
    const application = out.manifest.application?.[0]
    expect(removed(out.manifest['uses-permission'])).toEqual([PUSH_PERMISSION])
    expect(removed(application?.service)).toEqual(PUSH_SERVICES)
    expect(removed(application?.receiver)).toEqual([PUSH_RECEIVER])
  })

  it('leaves the rest alone: local alerts, their taps and the background check use other components', async () => {
    const out = withNoPush.removePush(await parse())
    const application = out.manifest.application?.[0]
    expect(named(out.manifest['uses-permission'], 'android.permission.CAMERA')).toEqual([
      { $: { 'android:name': 'android.permission.CAMERA' } },
    ])
    expect(named(out.manifest['uses-permission'], 'android.permission.INTERNET')).toHaveLength(1)
    expect(application?.$).toEqual({ 'android:allowBackup': 'false', 'android:name': '.MainApplication' })
    expect(application?.activity).toEqual([{ $: { 'android:exported': 'true', 'android:name': '.MainActivity' } }])
    // Everything it marks is one of the four push entries, nothing else.
    expect([
      ...removed(out.manifest['uses-permission']),
      ...removed(application?.service),
      ...removed(application?.receiver),
    ]).toEqual([PUSH_PERMISSION, ...PUSH_SERVICES, PUSH_RECEIVER])
  })

  it('declares the tools namespace that tools:node needs, even if the template lost it', async () => {
    const bare = TEMPLATE.replace(' xmlns:tools="http://schemas.android.com/tools"', '')
    expect(bare).not.toContain('xmlns:tools')
    const out = withNoPush.removePush(await parse(bare))
    expect(out.manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools')
  })

  it('adds each removal once, however often prebuild runs it', async () => {
    const once = withNoPush.removePush(await parse())
    const twice = withNoPush.removePush(structuredClone(once))
    expect(twice).toEqual(once)
    expect(named(twice.manifest['uses-permission'], PUSH_PERMISSION)).toHaveLength(1)
  })

  it('fails the build loudly if the manifest has no application to put the removals in', async () => {
    const noApp = await parse('<manifest xmlns:android="http://schemas.android.com/apk/res/android"></manifest>')
    expect(() => withNoPush.removePush(noApp)).toThrow()
  })

  it('writes them into AndroidManifest.xml when prebuild runs the plugin', async () => {
    const config = withNoPush({ name: 'Token X-ray', slug: 'token-xray' })
    const mod = config.mods?.android?.manifest
    expect(mod).toBeTypeOf('function')
    const result = await mod?.({
      modRequest: { introspect: false, modName: 'manifest', platform: 'android', projectRoot: '.' },
      modResults: await parse(),
      name: config.name,
      slug: config.slug,
    })
    expect(result?.modResults).toEqual(withNoPush.removePush(await parse()))
  })

  it('is one of the plugins app.json runs at prebuild', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-no-push')
  })
})
