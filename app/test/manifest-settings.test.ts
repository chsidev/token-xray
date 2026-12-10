import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

type XmlNode = { $: Record<string, string> }
type AndroidManifest = {
  manifest: { $: Record<string, string>; application?: XmlNode[]; 'uses-permission'?: XmlNode[] }
}
type ExpoConfig = {
  android?: { allowBackup?: boolean; blockedPermissions?: string[] }
  mods?: { android?: { manifest?: (config: Record<string, unknown>) => Promise<{ modResults: AndroidManifest }> } }
  name: string
  slug: string
}
type Plugin = (config: ExpoConfig) => ExpoConfig

const require = createRequire(import.meta.url)
const { AndroidConfig, XML } = require('expo/config-plugins') as {
  AndroidConfig: {
    AllowBackup: { withAllowBackup: Plugin }
    Permissions: { withInternalBlockedPermissions: Plugin }
  }
  XML: { parseXMLAsync: (xml: string) => Promise<unknown> }
}

const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as { expo: ExpoConfig }

// android/app/src/main/AndroidManifest.xml as `expo prebuild` writes it (SDK 58) before app.json's settings apply.
const TEMPLATE = `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.CAMERA"/>
  <uses-permission android:name="android.permission.INTERNET"/>
  <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" tools:replace="android:maxSdkVersion"/>
  <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>
  <uses-permission android:name="android.permission.VIBRATE"/>
  <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="32" tools:replace="android:maxSdkVersion"/>
  <application android:name=".MainApplication" android:allowBackup="true">
    <activity android:name=".MainActivity" android:exported="true"/>
  </application>
</manifest>`

// Permissions the app never uses. The libraries that declare them still ask for them, so app.json blocks them
// (tools:node="remove") and Gradle drops them from the merged manifest.
const UNUSED = [
  // Shared storage: the app reads and writes no files outside its own sandbox.
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  // Drawing over other apps: only the dev client's debug menu wants it, and debug builds add it back for themselves.
  'android.permission.SYSTEM_ALERT_WINDOW',
  // The Play Store install referrer (expo-application, via expo-notifications): nothing asks where the app came from.
  'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
  // Launcher badge counts (ShortcutBadger, via expo-notifications): alerts never set a badge.
  'android.permission.READ_APP_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
]

// Permissions the scanner, the local alerts and the 15-minute background check (WorkManager) need.
const NEEDED = [
  'android.permission.CAMERA', // the QR scanner
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE', // WorkManager runs the check only with a network
  'android.permission.POST_NOTIFICATIONS', // the alerts, Android 13+
  'android.permission.RECEIVE_BOOT_COMPLETED', // WorkManager and expo-notifications reschedule after a reboot
  'android.permission.WAKE_LOCK', // WorkManager keeps the CPU awake while the check runs
  'android.permission.FOREGROUND_SERVICE', // WorkManager's SystemForegroundService
  'android.permission.VIBRATE', // before Android 8, expo-notifications asks for the default vibration itself
]

/** app.json's Android settings, run through Expo's own prebuild steps, on the template manifest. */
async function prebuildManifest(): Promise<AndroidManifest> {
  const plugins = [AndroidConfig.AllowBackup.withAllowBackup, AndroidConfig.Permissions.withInternalBlockedPermissions]
  const config = plugins.reduce<ExpoConfig>((cfg, plugin) => plugin(cfg), structuredClone(appJson.expo))
  // Like prebuild, each step gets the whole config: Expo's steps read their setting from it when they run.
  const result = await config.mods?.android?.manifest?.({
    ...config,
    modRequest: { introspect: false, modName: 'manifest', platform: 'android', projectRoot: '.' },
    modResults: await XML.parseXMLAsync(TEMPLATE),
  })
  if (!result) {
    throw new Error('app.json registers no Android manifest changes')
  }
  return result.modResults
}

const permissions = (manifest: AndroidManifest, removed: boolean) =>
  (manifest.manifest['uses-permission'] ?? [])
    .filter((n) => (n.$['tools:node'] === 'remove') === removed)
    .map((n) => n.$['android:name'])

describe('release manifest settings in app.json', () => {
  it('turns Android backup off, so the wallet session and the watchlist never leave the phone in a backup', async () => {
    expect(appJson.expo.android?.allowBackup).toBe(false)
    const manifest = await prebuildManifest()
    expect(manifest.manifest.application?.[0]?.$['android:allowBackup']).toBe('false')
  })

  it('removes every permission the app never uses', async () => {
    const manifest = await prebuildManifest()
    expect(permissions(manifest, true).sort()).toEqual([...UNUSED].sort())
  })

  it('keeps every permission the scanner, the local alerts and the background check need', async () => {
    expect(appJson.expo.android?.blockedPermissions?.filter((p) => NEEDED.includes(p))).toEqual([])
    const manifest = await prebuildManifest()
    expect(permissions(manifest, false).sort()).toEqual(
      ['android.permission.CAMERA', 'android.permission.INTERNET', 'android.permission.VIBRATE'].sort(),
    )
  })
})
