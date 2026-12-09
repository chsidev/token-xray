import type { ReactNode } from 'react'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

import { colors } from '@/theme/tokens'

type Glyph = { viewBox: number; draw: () => ReactNode }

// Stroke icons from the approved prototype. Each draws inside its own square viewBox; stroke and
// colour come from the <Svg> root so every glyph follows `color` and `strokeWidth`.
const glyphs = {
  alert: { viewBox: 16, draw: () => <Path d="M8 3v6M8 12.5v.5" /> },
  back: { viewBox: 22, draw: () => <Path d="M14 4l-7 7 7 7" /> },
  bell: { viewBox: 22, draw: () => <Path d="M5.5 15.5V10a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H4zM9 19.5h4" /> },
  camera: {
    viewBox: 22,
    draw: () => (
      <>
        <Path d="M4.5 7.5h2.6l1.5-2.2h4.8l1.5 2.2h2.6a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 16.5V9a1.5 1.5 0 0 1 1.5-1.5z" />
        <Circle cx={11} cy={12.5} r={3.2} />
      </>
    ),
  },
  check: { viewBox: 16, draw: () => <Path d="M3.5 8.5l3 3 6-7" /> },
  chevron: { viewBox: 22, draw: () => <Path d="M8 4l7 7-7 7" /> },
  clock: {
    viewBox: 22,
    draw: () => (
      <>
        <Circle cx={11} cy={11} r={8} />
        <Path d="M11 6.5V11l3 2" />
      </>
    ),
  },
  close: { viewBox: 20, draw: () => <Path d="M5 5l10 10M15 5L5 15" /> },
  copy: {
    viewBox: 22,
    draw: () => (
      <>
        <Rect x={7.5} y={7.5} width={11} height={11} rx={2.5} />
        <Path d="M14.5 4.5h-8a2 2 0 0 0-2 2v8" />
      </>
    ),
  },
  cross: { viewBox: 16, draw: () => <Path d="M4 4l8 8M12 4l-8 8" /> },
  /** Price went down. */
  down: { viewBox: 16, draw: () => <Path d="M8 3v9.5M3.5 8L8 12.5 12.5 8" /> },
  external: {
    viewBox: 16,
    draw: () => (
      <Path d="M6.5 3.5H4.5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V9.5M9.5 3.5h3v3M12.5 3.5L7.5 8.5" />
    ),
  },
  info: {
    viewBox: 22,
    draw: () => (
      <>
        <Circle cx={11} cy={11} r={8} />
        <Path d="M11 10v5M11 7v.5" />
      </>
    ),
  },
  lock: {
    viewBox: 22,
    draw: () => (
      <>
        <Rect x={4.5} y={9.5} width={13} height={9} rx={2.5} />
        <Path d="M7.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5" />
      </>
    ),
  },
  offline: {
    viewBox: 22,
    draw: () => (
      <Path d="M3 8.6a12 12 0 0 1 16 0M5.8 11.8a8 8 0 0 1 10.4 0M8.6 15a4 4 0 0 1 4.8 0M11 18.2v.3M4 4l14 14" />
    ),
  },
  paste: {
    viewBox: 22,
    draw: () => (
      <>
        <Rect x={4.5} y={4.5} width={13} height={14.5} rx={2.5} />
        <Path d="M8.5 3h5v3h-5zM8 11h6M8 14.5h4" />
      </>
    ),
  },
  question: { viewBox: 16, draw: () => <Path d="M5.8 6a2.2 2.2 0 1 1 3.1 2c-.6.3-.9.8-.9 1.4v.3M8 12.5v.5" /> },
  scan: {
    viewBox: 26,
    draw: () => (
      <Path d="M3 9V5a2 2 0 0 1 2-2h4M17 3h4a2 2 0 0 1 2 2v4M23 17v4a2 2 0 0 1-2 2h-4M9 23H5a2 2 0 0 1-2-2v-4M8 13h10" />
    ),
  },
  search: {
    viewBox: 22,
    draw: () => (
      <>
        <Circle cx={10} cy={10} r={6.5} />
        <Path d="M15 15l4.5 4.5" />
      </>
    ),
  },
  server: {
    viewBox: 22,
    draw: () => (
      <>
        <Rect x={3.5} y={4} width={15} height={6} rx={2} />
        <Rect x={3.5} y={12} width={15} height={6} rx={2} />
        <Path d="M7 7h.01M7 15h.01" />
      </>
    ),
  },
  share: {
    viewBox: 26,
    draw: () => (
      <>
        <Circle cx={19} cy={6} r={3} />
        <Circle cx={7} cy={13} r={3} />
        <Circle cx={19} cy={20} r={3} />
        <Path d="M9.6 11.5l6.8-4M9.6 14.5l6.8 4" />
      </>
    ),
  },
  /** The phone's flashlight. */
  torch: { viewBox: 22, draw: () => <Path d="M12.5 2.5L5 12.5h5.5l-1 7 7.5-10h-5.5z" /> },
  /** Price went up. */
  up: { viewBox: 16, draw: () => <Path d="M8 13V3.5M3.5 8L8 3.5 12.5 8" /> },
  wallet: {
    viewBox: 22,
    draw: () => (
      <>
        <Rect x={3} y={5.5} width={16} height={12} rx={2.5} />
        <Path d="M14 11.5h5" />
      </>
    ),
  },
  xray: {
    viewBox: 30,
    draw: () => (
      <>
        <Circle cx={15} cy={15} r={12} />
        <Path d="M8 11.5h14M6 15h18M8 18.5h14" />
      </>
    ),
  },
} satisfies Record<string, Glyph>

export type IconName = keyof typeof glyphs

export type IconProps = {
  color?: string
  name: IconName
  size?: number
  strokeWidth?: number
}

/** Decorative by default: pair it with visible text or give its parent an accessibilityLabel. */
export function Icon({ color = colors.ink, name, size = 22, strokeWidth = 2 }: IconProps) {
  const glyph: Glyph = glyphs[name]

  return (
    <Svg
      accessibilityElementsHidden
      fill="none"
      height={size}
      importantForAccessibility="no-hide-descendants"
      stroke={color}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      viewBox={`0 0 ${glyph.viewBox} ${glyph.viewBox}`}
      width={size}
    >
      {glyph.draw()}
    </Svg>
  )
}
