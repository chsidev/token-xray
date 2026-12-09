import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

const subscribe = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange)
  return () => subscription.remove()
}

const isActive = () => AppState.currentState === 'active'

/**
 * Whether the app is in front. Sign-in finishes while the wallet app is still on top, and Android blocks a
 * backgrounded app's network (the lookup fails as an unknown host), so wallet reads wait for this.
 */
export function useAppActive(): boolean {
  return useSyncExternalStore(subscribe, isActive)
}
