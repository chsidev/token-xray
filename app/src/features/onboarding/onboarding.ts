import { createOnboarding } from '@/features/onboarding/onboarding-gate'
import { currentLaunch } from '@/features/shell/launch'
import { readJson, STORAGE_KEYS, writeJson } from '@/lib/storage'

/**
 * The app's onboarding state for this launch: shown once, on the first normal launch. A share or an alert tap that
 * started the app goes straight through, and onboarding waits for the next normal launch (R84).
 */
export const onboarding = createOnboarding(
  { read: () => readJson(STORAGE_KEYS.onboarded), write: (value) => writeJson(STORAGE_KEYS.onboarded, value) },
  currentLaunch(),
)
