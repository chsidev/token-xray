import type { Status } from '@xray/shared'

/*
 * JS mirror of the @theme block in src/global.css. Components style themselves with Uniwind classes;
 * these values are for places classes can't reach: SVG icons, the StatusBar, navigation, reanimated.
 * Change both files together.
 */

export const colors = {
  ground: '#0B1016',
  chrome: '#0F151C',
  surface: '#131A22',
  surface2: '#1A2330',
  line: '#222C38',
  line2: '#26313F',
  line3: '#2A3644',
  lineChrome: '#1F2833',
  /** A text field's resting border: ≥ 3:1 on ground (3.5) and surface (3.2), WCAG 1.4.11. */
  lineField: '#5E6A7B',
  ink: '#EEF2F6',
  ink2: '#C4CDD8',
  muted: '#A9B4C2',
  faint: '#8793A3',
  accent: '#7FE3FF',
  accentInk: '#0B1016',
  accentSoft: '#0F2733',
  accentLine: '#1F3A48',
} as const

export type StatusStyle = { fg: string; soft: string; line: string; label: string }

/** Every status pairs its colour with an icon and a word; never show the colour alone. */
export const status: Record<Status, StatusStyle> = {
  red: { fg: '#FF6F61', soft: '#351817', line: '#5A2420', label: 'Red flag' },
  yellow: { fg: '#FFD36E', soft: '#33280F', line: '#54421A', label: 'Caution' },
  green: { fg: '#5EE0B0', soft: '#0F2E25', line: '#1D4A3C', label: 'OK' },
  unknown: { fg: '#A9B4C2', soft: '#1A2330', line: '#2A3644', label: 'Not checked' },
}

/** 4-pt scale, matching `--spacing: 4px` (class `p-4` = space[4] = 16). */
export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const

export const radii = {
  sm: 10,
  md: 14,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 999,
} as const

export const fonts = {
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_500Medium',
  monoSemibold: 'JetBrainsMono_600SemiBold',
} as const

/** Size / line height / tracking in px, matching the `--text-*` scale. */
export const typeScale = {
  numeral: { fontSize: 72, lineHeight: 70, letterSpacing: -2.88 },
  display: { fontSize: 34, lineHeight: 37, letterSpacing: -0.68 },
  title: { fontSize: 28, lineHeight: 32, letterSpacing: -0.56 },
  heading: { fontSize: 20, lineHeight: 25, letterSpacing: -0.2 },
  headline: { fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  body: { fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  callout: { fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  label: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 17, letterSpacing: 0 },
  overline: { fontSize: 12, lineHeight: 16, letterSpacing: 0.96 },
} as const

/** Motion durations in ms. Keep every transition at or under `slow`. */
export const motion = {
  fast: 150,
  base: 220,
  slow: 300,
} as const

/** Minimum touch target edge, in px. */
export const TOUCH_TARGET = 44

/** The bottom tab bar's height above the navigation inset, in px. */
export const TAB_BAR_HEIGHT = 64
/** A stacked screen's top bar (back or close button, title), in px. */
export const TOP_BAR_HEIGHT = 56

/** How much of the ground colour covers what sits behind a sheet or around the QR viewfinder. */
export const SCRIM_OPACITY = 0.78

/** Lifts something that floats over the content (a toast) off the cards beneath it. */
export const OVERLAY_SHADOW = '0px 12px 32px 0px rgba(0, 0, 0, 0.55)'
