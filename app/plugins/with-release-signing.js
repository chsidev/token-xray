const { withAppBuildGradle } = require('expo/config-plugins')

// Signs release builds with the owner's upload key when the build machine has it. With none of its properties set,
// release builds use the template's debug key, so anyone can still build a release APK without it.
//
// The key's location, alias and passwords are four Gradle project properties the owner keeps in their own
// ~/.gradle/gradle.properties (or passes with -P). They never live in the repo. The release signing config exists
// only when all four are set: a config with a missing store file would fail every release build. When only some
// are set (one forgotten or misspelled), the build stops and names the missing ones. Falling back would sign a
// "release" with the template's debug.keystore, a key anyone has, and its fingerprint could end up in the Worker's
// Digital Asset Links. The error carries property names only, and nothing added here prints or logs a value.
const MARKER = '// with-release-signing'
const READ_PROPERTIES = [
  `${MARKER}: the owner's upload key, from Gradle properties outside the repo. Release builds use it when all four`,
  '// are set and the debug key when none is; anything between stops the build. Never print these values.',
  'def uploadKey = [',
  "    TOKENXRAY_UPLOAD_STORE_FILE: findProperty('TOKENXRAY_UPLOAD_STORE_FILE'),",
  "    TOKENXRAY_UPLOAD_STORE_PASSWORD: findProperty('TOKENXRAY_UPLOAD_STORE_PASSWORD'),",
  "    TOKENXRAY_UPLOAD_KEY_ALIAS: findProperty('TOKENXRAY_UPLOAD_KEY_ALIAS'),",
  "    TOKENXRAY_UPLOAD_KEY_PASSWORD: findProperty('TOKENXRAY_UPLOAD_KEY_PASSWORD'),",
  ']',
  'def missingUploadKey = uploadKey.findAll { name, value -> !value }.keySet()',
  'if (missingUploadKey && missingUploadKey.size() < uploadKey.size()) {',
  '    throw new GradleException("Release signing needs all four TOKENXRAY_UPLOAD_* properties, or none to use the debug key. Missing: ${missingUploadKey.join(\', \')}")',
  '}',
  'def hasUploadKey = missingUploadKey.isEmpty()',
].join('\n')

/** The release signing config, indented to sit inside the template's signing configs block. */
function releaseConfig(indent) {
  return [
    'if (hasUploadKey) {',
    '    release {',
    '        storeFile file(uploadKey.TOKENXRAY_UPLOAD_STORE_FILE)',
    '        storePassword uploadKey.TOKENXRAY_UPLOAD_STORE_PASSWORD',
    '        keyAlias uploadKey.TOKENXRAY_UPLOAD_KEY_ALIAS',
    '        keyPassword uploadKey.TOKENXRAY_UPLOAD_KEY_PASSWORD',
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
