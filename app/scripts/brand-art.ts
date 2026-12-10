/*
 * The launcher icon, splash and notification icon, drawn as SVG from the in-app mark's own geometry (BRAND_MARK).
 * Pure: render-brand-assets.ts turns these into the PNGs app.json points at. Run by Node directly (type stripping),
 * so imports carry their .ts extension.
 */
import { BRAND_MARK } from '../src/theme/brand-mark.ts'
import { colors } from '../src/theme/tokens.ts'

/** Android crops adaptive-icon layers to shapes that always keep the central 66 dp of the 108 dp layer. */
export const ADAPTIVE_SAFE_SHARE = 66 / 108
/** A status-bar icon is 24 dp; its artwork should stay inside the central 22 dp. */
export const NOTIFICATION_LIVE_SHARE = 22 / 24
/** The splash image's width on screen, in dp. app.json's expo-splash-screen `imageWidth` must match. */
export const SPLASH_IMAGE_WIDTH_DP = 128
/** Android 12+ shows a splash icon without a background inside a 192 dp circle. */
export const SPLASH_SAFE_DP = 192

/** Android draws notification and themed icons from the alpha channel alone: white on transparent. */
const SILHOUETTE = '#FFFFFF'
/** The glow's blur, in the mark's own 30-unit box; a blur reaches about three times this. */
const GLOW_BLUR = 1.1
const GLOW_OPACITY = 0.55

export type BrandAsset = Readonly<{
  /** File name under assets/images. */
  file: string
  /** Edge of the square PNG, in px. */
  size: number
  /** The canvas colour, or null for transparent. */
  background: string | null
  /** The mark's colour. */
  paint: string
  /** The lens's outer diameter (stroke included) as a share of the canvas edge. */
  lensShare: number
  /** Stroke width in the mark's 30-unit box. Heavier where the icon is shown small. */
  strokeWidth: number
  /** A soft accent glow under the mark: the radiograph look. Never on silhouettes. */
  glow: boolean
}>

// Full-bleed square icon (legacy launchers, stores): the mark on the ground colour.
const LAUNCHER_ICON: BrandAsset = {
  background: colors.ground,
  file: 'icon.png',
  glow: true,
  lensShare: 0.56,
  paint: colors.accent,
  size: 1024,
  strokeWidth: BRAND_MARK.strokeWidth,
}

export const BRAND_ASSETS: readonly BrandAsset[] = [
  LAUNCHER_ICON,
  // Adaptive icon front layer; app.json sets the layer behind it to the ground colour.
  {
    background: null,
    file: 'android-icon-foreground.png',
    glow: true,
    lensShare: 0.46,
    paint: colors.accent,
    size: 1024,
    strokeWidth: BRAND_MARK.strokeWidth,
  },
  // Android 13+ themed icon: the launcher tints this silhouette.
  {
    background: null,
    file: 'android-icon-monochrome.png',
    glow: false,
    lensShare: 0.46,
    paint: SILHOUETTE,
    size: 1024,
    strokeWidth: BRAND_MARK.strokeWidth,
  },
  // Status bar and notification shade: 24 dp at xxxhdpi.
  {
    background: null,
    file: 'notification-icon.png',
    glow: false,
    lensShare: 0.875,
    paint: SILHOUETTE,
    size: 96,
    strokeWidth: 2.6,
  },
  // Launch splash, centred on the ground colour.
  {
    background: null,
    file: 'splash-icon.png',
    glow: true,
    lensShare: 0.74,
    paint: colors.accent,
    size: 1024,
    strokeWidth: BRAND_MARK.strokeWidth,
  },
]

/**
 * The icon a wallet shows beside the app's name when it asks the person to approve (the Mobile Wallet Adapter
 * identity icon). The launcher icon at 256 px, written into the Worker, which serves it at /icon.png. Like every
 * `file`, the path is relative to assets/images.
 */
export const IDENTITY_ICON: BrandAsset = { ...LAUNCHER_ICON, file: '../../../worker/src/icon.png', size: 256 }

export type MarkPlacement = {
  /** Canvas px per unit of the mark's 30-unit box. */
  scale: number
  /** Where the lens centre lands on the canvas (both axes). */
  centre: number
  /** The lens's outer edge, stroke included, in px. */
  outerRadius: number
  /** How far the glow spreads past the stroke, in px (0 without a glow). */
  glowReach: number
}

/** Scales the 30-unit mark so its lens fills `lensShare` of the canvas, centred. */
export function markPlacement(asset: BrandAsset): MarkPlacement {
  const outerInBox = BRAND_MARK.lens.r + asset.strokeWidth / 2
  const outerRadius = (asset.size * asset.lensShare) / 2
  const scale = outerRadius / outerInBox
  return { centre: asset.size / 2, glowReach: asset.glow ? 3 * GLOW_BLUR * scale : 0, outerRadius, scale }
}

const num = (value: number) => String(Number(value.toFixed(3)))

function mark(paint: string, strokeWidth: number): string {
  const { lens, lines } = BRAND_MARK
  return (
    `<circle cx="${lens.cx}" cy="${lens.cy}" r="${lens.r}" fill="none" stroke="${paint}" stroke-width="${strokeWidth}"/>` +
    `<path d="${lines}" fill="none" stroke="${paint}" stroke-width="${strokeWidth}" stroke-linecap="round"/>`
  )
}

/** The asset as a standalone SVG document, ready to rasterise at `asset.size`. */
export function assetSvg(asset: BrandAsset): string {
  const { centre, scale } = markPlacement(asset)
  const { size } = asset
  const origin = centre - BRAND_MARK.lens.cx * scale
  const shape = mark(asset.paint, asset.strokeWidth)
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
  ]
  if (asset.background !== null) {
    parts.push(`<rect width="${size}" height="${size}" fill="${asset.background}"/>`)
  }
  if (asset.glow) {
    parts.push(
      '<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%">' +
        `<feGaussianBlur stdDeviation="${GLOW_BLUR}"/></filter></defs>`,
    )
  }
  parts.push(`<g transform="translate(${num(origin)} ${num(origin)}) scale(${num(scale)})">`)
  if (asset.glow) {
    parts.push(`<g filter="url(#glow)" opacity="${GLOW_OPACITY}">${shape}</g>`)
  }
  parts.push(shape, '</g></svg>')
  return parts.join('')
}
