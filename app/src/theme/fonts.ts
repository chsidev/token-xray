import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium'
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold'
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium'
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold'
import { useFonts } from 'expo-font'

import { fonts } from '@/theme/tokens'

// Per-weight imports keep unused faces (italics, thin, black) out of the APK.
// The keys are the fontFamily names that global.css and tokens.ts refer to.
const fontSources = {
  [fonts.display]: SpaceGrotesk_700Bold,
  [fonts.displayMedium]: SpaceGrotesk_500Medium,
  [fonts.body]: Inter_400Regular,
  [fonts.bodyMedium]: Inter_500Medium,
  [fonts.bodySemibold]: Inter_600SemiBold,
  [fonts.bodyBold]: Inter_700Bold,
  [fonts.mono]: JetBrainsMono_500Medium,
  [fonts.monoSemibold]: JetBrainsMono_600SemiBold,
}

/**
 * Loads the app's three families. Resolves `true` once the app can render: when the fonts are in, or when
 * they failed to load, so a missing font degrades to the system face instead of a stuck splash screen.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(fontSources)

  return loaded || error !== null
}
