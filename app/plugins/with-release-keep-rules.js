const fs = require('fs')
const path = require('path')
const { withDangerousMod } = require('expo/config-plugins')

// Keep rules the release build needs that a library doesn't ship correctly for R8 full mode.
//
// expo-background-task runs on WorkManager, which opens its Room database at app start (androidx.startup) by
// calling the generated WorkDatabase_Impl's no-argument constructor by reflection. Room 2.6's own rule,
// `-keep class * extends androidx.room.RoomDatabase`, names no members. ProGuard read that as keeping the default
// constructor too; R8 full mode (the Android Gradle Plugin's default) does not, so it strips the constructor and
// the release app dies before its first screen with NoSuchMethodException: WorkDatabase_Impl.<init>. Room 2.7
// ships this exact rule.
const MARKER = '# with-release-keep-rules'
const RULES = [MARKER, '-keep class * extends androidx.room.RoomDatabase { <init>(); }']

/** proguard-rules.pro with our rules added at the end, once. */
function addReleaseKeepRules(contents) {
  if (contents.includes(MARKER)) {
    return contents
  }
  return `${contents.trimEnd()}\n\n${RULES.join('\n')}\n`
}

function withReleaseKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro')
      fs.writeFileSync(file, addReleaseKeepRules(fs.readFileSync(file, 'utf8')))
      return cfg
    },
  ])
}

module.exports = withReleaseKeepRules
module.exports.addReleaseKeepRules = addReleaseKeepRules
