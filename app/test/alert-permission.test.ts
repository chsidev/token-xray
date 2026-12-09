import { describe, expect, it } from 'vitest'

import { alertPermission } from '@/features/watch/alert-permission'

// What expo-notifications reports on Android 13+: "denied" with canAskAgain until the person has said no twice,
// including before the app has ever asked. Only the app knows whether it asked.
const never = { canAskAgain: true, granted: false }

describe('alertPermission', () => {
  it('is granted when Android says so, whatever happened before', () => {
    expect(alertPermission({ canAskAgain: true, granted: true }, false)).toBe('granted')
    expect(alertPermission({ canAskAgain: false, granted: true }, true)).toBe('granted')
  })

  it('is undetermined before the app has asked, so the first Watch asks', () => {
    expect(alertPermission(never, false)).toBe('undetermined')
  })

  it('is denied once the app has asked and the answer was no (Settings is the way back)', () => {
    expect(alertPermission(never, true)).toBe('denied')
  })

  it('is denied when Android will not show the prompt any more', () => {
    expect(alertPermission({ canAskAgain: false, granted: false }, false)).toBe('denied')
  })
})
