import { describe, expect, it } from 'vitest'

import { createOnboarding, onboardingGate, type OnboardingStorage } from '@/features/onboarding/onboarding-gate'
import { launchSource } from '@/features/shell/launch-source'

/** One phone's storage: survives between "launches" (stores created on it). */
function phone(initial?: unknown): OnboardingStorage & { stored: () => unknown } {
  let value = initial
  return {
    read: () => value,
    stored: () => value,
    write: (next) => {
      value = next
    },
  }
}

describe('launchSource', () => {
  it('is the launcher when nothing is waiting to be handled', () => {
    expect(launchSource({ alertPending: false, sharePending: false })).toBe('launcher')
  })

  it('is a share when Android started the app to deliver one', () => {
    expect(launchSource({ alertPending: false, sharePending: true })).toBe('share')
  })

  it('is an alert when a tapped notification started the app', () => {
    expect(launchSource({ alertPending: true, sharePending: false })).toBe('alert')
  })

  it('never reads as a plain launch when either is waiting', () => {
    expect(launchSource({ alertPending: true, sharePending: true })).not.toBe('launcher')
  })
})

describe('onboardingGate', () => {
  it('shows onboarding on the first normal launch', () => {
    expect(onboardingGate({ launch: 'launcher', onboarded: false })).toBe('show')
  })

  it('stays out of the way of a share that cold-started the app, until a later launch', () => {
    expect(onboardingGate({ launch: 'share', onboarded: false })).toBe('later')
  })

  it('stays out of the way of an alert tap that cold-started the app, until a later launch', () => {
    expect(onboardingGate({ launch: 'alert', onboarded: false })).toBe('later')
  })

  it('never shows again once onboarded, however the app was started', () => {
    for (const launch of ['launcher', 'share', 'alert'] as const) {
      expect(onboardingGate({ launch, onboarded: true })).toBe('done')
    }
  })

  it('treats anything but a stored true as not onboarded (old or damaged data)', () => {
    expect(createOnboarding(phone('yes'), 'launcher').$show.get()).toBe(true)
    expect(createOnboarding(phone(1), 'launcher').$show.get()).toBe(true)
    expect(createOnboarding(phone(null), 'launcher').$show.get()).toBe(true)
  })
})

describe('createOnboarding', () => {
  it('shows on a fresh install and stops for good once completed (skip or finish)', () => {
    const disk = phone()
    const first = createOnboarding(disk, 'launcher')
    expect(first.$show.get()).toBe(true)

    first.complete()
    expect(first.$show.get()).toBe(false)
    expect(disk.stored()).toBe(true)

    // The next launch reads the flag back.
    expect(createOnboarding(disk, 'launcher').$show.get()).toBe(false)
  })

  it('lets a share cold start through, then shows on the next normal launch', () => {
    const disk = phone()
    const shareLaunch = createOnboarding(disk, 'share')
    expect(shareLaunch.$show.get()).toBe(false)
    // Skipping it for this launch doesn't count as having seen it.
    expect(disk.stored()).toBeUndefined()

    expect(createOnboarding(disk, 'launcher').$show.get()).toBe(true)
  })

  it('lets an alert cold start through, then shows on the next normal launch', () => {
    const disk = phone()
    expect(createOnboarding(disk, 'alert').$show.get()).toBe(false)
    expect(createOnboarding(disk, 'launcher').$show.get()).toBe(true)
  })

  it('completing twice is harmless', () => {
    const disk = phone()
    const onboarding = createOnboarding(disk, 'launcher')
    onboarding.complete()
    onboarding.complete()
    expect(onboarding.$show.get()).toBe(false)
    expect(disk.stored()).toBe(true)
  })
})
