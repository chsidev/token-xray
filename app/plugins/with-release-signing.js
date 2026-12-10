const { withAppBuildGradle } = require('expo/config-plugins')

// Signs release builds with the owner's upload key when the build machine has it, and with the template's debug
// key otherwise, so anyone can still build a release APK without it.
//
// The key's location, alias and passwords are four Gradle project properties the owner keeps in their own
// ~/.gradle/gradle.properties (or passes with -P). They never live in the repo. The release signing config exists
// only when all four are set: a config with a missing store file would fail every release build. Nothing added
// here prints or logs a value.
const MARKER = '// with-release-signing'
const READ_PROPERTIES = [
  `${MARKER}: the owner's upload key, from Gradle properties outside the repo. Release builds use it only when all`,
  '// four are set, and the debug key otherwise. Never print these values.',
  'def uploadKey = [',
  "    storeFile: findProperty('TOKENXRAY_UPLOAD_STORE_FILE'),",
  "    storePassword: findProperty('TOKENXRAY_UPLOAD_STORE_PASSWORD'),",
  "    keyAlias: findProperty('TOKENXRAY_UPLOAD_KEY_ALIAS'),",
  "    keyPassword: findProperty('TOKENXRAY_UPLOAD_KEY_PASSWORD'),",
  ']',
  'def hasUploadKey = uploadKey.values().every { it }',
].join('\n')

/** The release signing config, indented to sit inside the template's signing configs block. */
function releaseConfig(indent) {
  return [
    'if (hasUploadKey) {',
    '    release {',
    '        storeFile file(uploadKey.storeFile)',
    '        storePassword uploadKey.storePassword',
    '        keyAlias uploadKey.keyAlias',
    '        keyPassword uploadKey.keyPassword',
    '    }',
    '}',
  ]
    .map((line) => indent + line)
    .join('\n')
}

/** `contents` with `pattern` replaced; throws when nothing matched, so a template change can never pass silently. */
function replaceOrThrow(contents, pattern, replacement, what) {
  const out = contents.replace(pattern, replacement)
  if (out === contents) {
    throw new Error(`with-release-signing: could not find ${what} in android/app/build.gradle`)
  }
  return out
}

/** app/build.gradle with the upload-key signing added, once. */
function addReleaseSigning(contents) {
  if (contents.includes(MARKER)) {
    return contents
  }
  let out = replaceOrThrow(contents, /^android\s*\{\s*$/m, (line) => `${READ_PROPERTIES}\n\n${line}`, '`android {`')
  out = replaceOrThrow(
    out,
    /^([ \t]*)signingConfigs\s*\{[ \t]*$/m,
    (line, indent) => `${line}\n${releaseConfig(`${indent}    `)}`,
    '`signingConfigs {`',
  )
  out = replaceOrThrow(
    out,
    /(\bbuildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
    '$1signingConfig hasUploadKey ? signingConfigs.release : signingConfigs.debug',
    "the release build type's `signingConfig signingConfigs.debug`",
  )
  return out
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-release-signing: expected a Groovy android/app/build.gradle')
    }
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents)
    return cfg
  })
}

module.exports = withReleaseSigning
module.exports.addReleaseSigning = addReleaseSigning
