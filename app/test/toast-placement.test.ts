import { describe, expect, it } from 'vitest'

import { toastPlacement } from '@/theme/toast-placement'
import { space, TAB_BAR_HEIGHT, TOP_BAR_HEIGHT } from '@/theme/tokens'

const insets = { bottom: 24, top: 32 }

describe('toastPlacement', () => {
  it('sits just above the tab bar on the tab screens, clear of every tab', () => {
    for (const segments of [['(tabs)'], ['(tabs)', 'watchlist'], ['(tabs)', 'wallet']]) {
      expect(toastPlacement(segments, insets)).toEqual({
        edge: 'bottom',
        offset: insets.bottom + TAB_BAR_HEIGHT + space[4],
      })
    }
  })

  it("moves to the top on stacked screens, where the bottom holds the screen's own actions (the Watch button)", () => {
    for (const segments of [['result', '[address]'], ['scan'], ['onboarding'], ['+not-found']]) {
      expect(toastPlacement(segments, insets)).toEqual({ edge: 'top', offset: insets.top + TOP_BAR_HEIGHT + space[2] })
    }
  })

  it('keeps clear of the back button: the top placement starts below the top bar', () => {
    const { offset } = toastPlacement(['result', '[address]'], insets)
    expect(offset).toBeGreaterThan(insets.top + TOP_BAR_HEIGHT)
  })

  it('uses the top while the route is not known yet (nothing else to cover)', () => {
    expect(toastPlacement([], insets).edge).toBe('top')
  })
})
