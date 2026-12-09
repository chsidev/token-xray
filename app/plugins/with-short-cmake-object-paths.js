const { withAppBuildGradle } = require('expo/config-plugins')

// Lets the Android build run from an ordinary Windows checkout.
//
// The app module compiles React Native codegen for the autolinked libraries. For sources outside the CMake
// tree, CMake names each object after the source's full path, so react-native-gesture-handler's codegen
// objects reach ~270 characters relative to the build directory. The ninja bundled with the SDK's CMake
// (1.10) refuses any path over 260 characters ("Filename longer than 260 characters"), even with Windows
// long paths enabled. CMake would normally replace such names with a hash, but the Android Gradle Plugin
// passes -DCMAKE_OBJECT_PATH_MAX=1024, which turns that off. Arguments set here come after the plugin's,
// so this restores CMake's Windows default and long object names get hashed again.
const MARKER = '// with-short-cmake-object-paths'
const OBJECT_PATH_MAX = 250

module.exports = function withShortCmakeObjectPaths(config) {
  return withAppBuildGradle(config, (cfg) => {
    const gradle = cfg.modResults
    if (gradle.language !== 'groovy') {
      throw new Error('with-short-cmake-object-paths: expected a Groovy app/build.gradle')
    }
    if (gradle.contents.includes(MARKER)) {
      return cfg
    }

    const anchor = /^android\s*\{\s*$/m
    if (!anchor.test(gradle.contents)) {
      throw new Error('with-short-cmake-object-paths: could not find the `android {` block in app/build.gradle')
    }

    const block = [
      `    ${MARKER}`,
      '    defaultConfig {',
      '        externalNativeBuild {',
      '            cmake {',
      `                arguments "-DCMAKE_OBJECT_PATH_MAX=${OBJECT_PATH_MAX}"`,
      '            }',
      '        }',
      '    }',
    ].join('\n')
    gradle.contents = gradle.contents.replace(anchor, (line) => `${line}\n${block}\n`)

    return cfg
  })
}
