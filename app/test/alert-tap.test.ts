import { describe, expect, it, vi } from 'vitest'

import { alertAddress, createAlertTapHandler } from '@/features/watch/alert-tap'

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

/** The shape expo-notifications hands over when a notification is tapped. */
const tap = (data: unknown, identifier = 'watch-1', date = 1_765_000_000_000) => ({
  actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
  notification: { date, request: { content: { body: 'b', data, title: 't' }, identifier, trigger: null } },
})

describe('alertAddress', () => {
  it('reads the token address an alert carries', () => {
    expect(alertAddress(tap({ address: BONK }))).toBe(BONK)
  })

  it('refuses anything that is not a Solana address, so a tap can only open a token X-ray', () => {
    for (const data of [{ address: 'not-an-address' }, { address: '../wallet' }, { address: 42 }, {}, null, 'x']) {
      expect(alertAddress(tap(data))).toBeNull()
    }
  })

  it('refuses responses that are not shaped like a notification tap', () => {
    for (const response of [null, undefined, 'tap', {}, { notification: null }, { notification: { request: {} } }]) {
      expect(alertAddress(response)).toBeNull()
    }
  })
})

describe('createAlertTapHandler', () => {
  it('opens the X-ray of the tapped alert', () => {
    const open = vi.fn()
    const handle = createAlertTapHandler(open)
    expect(handle(tap({ address: BONK }))).toBe(true)
    expect(open).toHaveBeenCalledWith(BONK)
  })

  it('opens it once when the same tap is reported twice (launch response and listener on a cold start)', () => {
    const open = vi.fn()
    const handle = createAlertTapHandler(open)
    handle(tap({ address: BONK }))
    expect(handle(tap({ address: BONK }))).toBe(false)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('opens again for a later alert about the same token', () => {
    const open = vi.fn()
    const handle = createAlertTapHandler(open)
    handle(tap({ address: BONK }, 'watch-1', 1))
    handle(tap({ address: BONK }, 'watch-1', 2))
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('ignores a tap with no valid address', () => {
    const open = vi.fn()
    expect(createAlertTapHandler(open)(tap({ address: 'nope' }))).toBe(false)
    expect(open).not.toHaveBeenCalled()
  })
})
