import { atom, type ReadableAtom } from 'nanostores'

import type { LaunchSource } from '@/features/shell/launch-source'

/**
 * - show:  first normal launch, so introduce the app.
 * - later: not onboarded yet, but a share or an alert tap started the app; the person's intent wins this time.
 * - done:  onboarded before; never again.
 */
export type OnboardingGate = 'show' | 'later' | 'done'

export function onboardingGate({ launch, onboarded }: { launch: LaunchSource; onboarded: boolean }): OnboardingGate {
  if (onboarded) {
    return 'done'
  }
  return launch === 'launcher' ? 'show' : 'later'
}

/** Where the "onboarded" flag lives (MMKV in the app). */
export type OnboardingStorage = { read: () => unknown; write: (value: true) => void }

export type Onboarding = {
  /** True while this launch should show onboarding. Decided once, at launch. */
  $show: ReadableAtom<boolean>
  /** Skip or finish: never show it again. */
  complete: () => void
}

export function createOnboarding(storage: OnboardingStorage, launch: LaunchSource): Onboarding {
  const $show = atom(onboardingGate({ launch, onboarded: storage.read() === true }) === 'show')
  return {
    $show,
    complete: () => {
      storage.write(true)
      $show.set(false)
    },
  }
}
