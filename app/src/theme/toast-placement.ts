import { space, TAB_BAR_HEIGHT, TOP_BAR_HEIGHT } from '@/theme/tokens'

export type ToastPlacement = { edge: 'top' | 'bottom'; offset: number }

/**
 * Where a toast sits, so it never covers the control that raised it. On the tab screens it sits just above the tab
 * bar, the familiar place. Stacked screens (a token's X-ray, the scanner) keep their actions at the bottom (the
 * Watch button sits there once the report is scrolled through), so there it drops in under the top bar instead,
 * clear of the back button. `segments` is the current route (expo-router's useSegments).
 */
export function toastPlacement(segments: readonly string[], insets: { bottom: number; top: number }): ToastPlacement {
  if (segments[0] === '(tabs)') {
    return { edge: 'bottom', offset: insets.bottom + TAB_BAR_HEIGHT + space[4] }
  }
  return { edge: 'top', offset: insets.top + TOP_BAR_HEIGHT + space[2] }
}
