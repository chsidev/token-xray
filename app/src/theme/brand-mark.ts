/*
 * The X-ray mark's geometry: a lens with three scan lines, drawn in a 30 × 30 box. The one source for the in-app
 * <BrandMark> and for the launcher icon, splash and notification icon (scripts/render-brand-assets.ts), so they
 * can't drift apart. Plain data with no imports: Node runs the asset script straight from this file.
 */
export const BRAND_MARK = {
  /** Edge of the square drawing box. */
  box: 30,
  lens: { cx: 15, cy: 15, r: 12.5 },
  /** The three scan lines, middle one longest. */
  lines: 'M8 11.5h14M6 15h18M8 18.5h14',
  strokeWidth: 2,
} as const
