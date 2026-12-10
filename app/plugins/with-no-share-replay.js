const { withMainActivity } = require('expo/config-plugins')

// Stops a share from opening again after Android has killed the app in the background.
//
// When text shared from another app starts Token X-ray, that SEND intent becomes the activity's intent for good.
// If Android later kills the process (memory pressure) and the person comes back (launcher icon, Recents or a
// watch alert), Android recreates the activity with that same old intent. expo-share-intent reads the intent in
// onCreate and hands the share over again, so the app opens a token's X-ray from minutes or hours ago instead of
// where the person left it; with an alert tap on top, two X-rays get stacked. A recreated activity is the only one
// with saved state, so the guard swaps its intent for a plain launch before React Native starts. A share that
// starts the app fresh, or arrives while it runs (onNewIntent), is untouched.
const MARKER = '// with-no-share-replay'
// The one pattern both the check and the insert use: the line, with whatever indentation the template gives it.
const ANCHOR = /^([ \t]*)super\.onCreate\(null\)/m
const IMPORT = 'import android.content.Intent'
const BUNDLE_IMPORT = 'import android.os.Bundle'

/** MainActivity.kt with the restore guard added just before React Native starts, once. Throws rather than skip it. */
function addRestoreGuard(contents) {
  if (contents.includes(MARKER)) {
    return contents
  }
  const anchor = ANCHOR.exec(contents)
  if (anchor === null) {
    throw new Error('with-no-share-replay: could not find `super.onCreate(null)` in MainActivity.kt')
  }
  const indent = anchor[1]
  const guard = [
    `${indent}${MARKER}: a restored activity still carries the share that first opened it; that share was handled.`,
    `${indent}if (savedInstanceState != null && intent?.type != null) {`,
    `${indent}  intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)`,
    `${indent}}`,
  ].join('\n')
  const withGuard = contents.replace(ANCHOR, (line) => `${guard}\n${line}`)
  if (withGuard === contents) {
    throw new Error('with-no-share-replay: the guard was not added to MainActivity.kt')
  }
  if (withGuard.includes(IMPORT)) {
    return withGuard
  }
  const withImport = withGuard.replace(BUNDLE_IMPORT, `${IMPORT}\n${BUNDLE_IMPORT}`)
  if (withImport === withGuard) {
    throw new Error(`with-no-share-replay: could not add \`${IMPORT}\` next to \`${BUNDLE_IMPORT}\` in MainActivity.kt`)
  }
  return withImport
}

function withNoShareReplay(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('with-no-share-replay: expected a Kotlin MainActivity')
    }
    cfg.modResults.contents = addRestoreGuard(cfg.modResults.contents)
    return cfg
  })
}

module.exports = withNoShareReplay
module.exports.addRestoreGuard = addRestoreGuard
