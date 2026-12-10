const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins')

// Takes push messaging (Firebase Cloud Messaging) out of the app.
//
// Token X-ray's alerts are local notifications: the background watch check posts them on the phone itself. There is
// no push server and the app never asks for a push token. expo-notifications still bundles Firebase Cloud Messaging,
// and its library manifests add an exported receiver that Google Play services can wake the app through, two
// messaging services and the permission to receive push messages. Marking each one tools:node="remove" makes Gradle
// drop it when it merges the library manifests. Local alerts, their taps and the boot/reschedule receivers use other
// components and are untouched.
const REMOVED = [
  ['uses-permission', 'com.google.android.c2dm.permission.RECEIVE'],
  ['service', 'expo.modules.notifications.service.ExpoFirebaseMessagingService'],
  ['service', 'com.google.firebase.messaging.FirebaseMessagingService'],
  ['receiver', 'com.google.firebase.iid.FirebaseInstanceIdReceiver'],
]

/** The app's AndroidManifest with every push entry marked for removal at merge time, once. */
function removePush(androidManifest) {
  const manifest = AndroidConfig.Manifest.ensureToolsAvailable(androidManifest)
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest)
  for (const [tag, name] of REMOVED) {
    const parent = tag === 'uses-permission' ? manifest.manifest : application
    const others = (parent[tag] ?? []).filter((node) => node.$['android:name'] !== name)
    parent[tag] = [...others, { $: { 'android:name': name, 'tools:node': 'remove' } }]
  }
  return manifest
}

function withNoPush(config) {
  return withAndroidManifest(config, (cfg) => {
    cfg.modResults = removePush(cfg.modResults)
    return cfg
  })
}

module.exports = withNoPush
module.exports.removePush = removePush
