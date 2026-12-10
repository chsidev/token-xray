import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  ADAPTIVE_SAFE_SHARE,
  assetSvg,
  BRAND_ASSETS,
  IDENTITY_ICON,
  markPlacement,
  NOTIFICATION_LIVE_SHARE,
  SPLASH_IMAGE_WIDTH_DP,
  SPLASH_SAFE_DP,
  type BrandAsset,
} from '../scripts/brand-art'
import { BRAND_MARK } from '@/theme/brand-mark'
import { colors } from '@/theme/tokens'

const asset = (file: string): BrandAsset => {
  const found = BRAND_ASSETS.find((a) => a.file === file)
  if (!found) {
    throw new Error(`no asset ${file}`)
  }
  return found
}

type AppJson = {
  expo: { android: { adaptiveIcon: unknown }; icon: string; plugins: (string | [string, unknown])[] }
}
const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')) as AppJson

const pluginOptions = (name: string): unknown => {
  const entry = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === name)
  return Array.isArray(entry) ? entry[1] : undefined
}

/** Every colour named in an SVG's paint attributes, upper-cased. */
const paints = (svg: string) =>
  [...svg.matchAll(/(?:fill|stroke|flood-color)="(#[0-9a-fA-F]{6})"/g)].map((m) => (m[1] ?? '').toUpperCase())

describe('BRAND_ASSETS', () => {
  it('replaces every Expo template image app.json points at, and nothing else', () => {
    expect(BRAND_ASSETS.map((a) => a.file).sort()).toEqual([
      'android-icon-foreground.png',
      'android-icon-monochrome.png',
      'icon.png',
      'notification-icon.png',
      'splash-icon.png',
    ])
  })

  it('draws the mark in the accent on ground for the full icon', () => {
    const icon = asset('icon.png')
    expect(icon.background).toBe(colors.ground)
    expect(icon.paint).toBe(colors.accent)
    expect(icon.size).toBe(1024)
  })

  it('keeps the adaptive foreground and splash on transparent, so the ground colour behind them shows', () => {
    expect(asset('android-icon-foreground.png').background).toBeNull()
    expect(asset('splash-icon.png').background).toBeNull()
  })

  it('is what app.json uses: the same files, the ground colour behind them, and the splash at its planned width', () => {
    const expo = appJson.expo
    const splash = pluginOptions('expo-splash-screen')
    const notifications = pluginOptions('expo-notifications')
    expect(expo.icon).toBe('./assets/images/icon.png')
    expect(expo.android.adaptiveIcon).toEqual({
      backgroundColor: colors.ground,
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    })
    expect(splash).toMatchObject({
      android: { image: './assets/images/splash-icon.png', imageWidth: SPLASH_IMAGE_WIDTH_DP },
      backgroundColor: colors.ground,
    })
    expect(notifications).toMatchObject({ icon: './assets/images/notification-icon.png' })
  })
})

describe('IDENTITY_ICON', () => {
  it('is the launcher icon, smaller, for wallets to show beside the app name', () => {
    const { file: _file, size, ...look } = IDENTITY_ICON
    const { file: _launcherFile, size: _launcherSize, ...launcher } = asset('icon.png')
    expect(look).toEqual(launcher)
    expect(size).toBe(256)
  })

  it('is written where the Worker bundles it to serve at /icon.png, at that size', () => {
    const target = new URL(IDENTITY_ICON.file, new URL('../assets/images/', import.meta.url))
    expect(target.href).toBe(new URL('../../worker/src/icon.png', import.meta.url).href)
    const png = readFileSync(target)
    expect(png.subarray(12, 16).toString('latin1')).toBe('IHDR')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([256, 256])
  })
})

describe('markPlacement', () => {
  it('centres the lens on the canvas', () => {
    for (const a of BRAND_ASSETS) {
      const p = markPlacement(a)
      expect(p.centre).toBeCloseTo(a.size / 2, 6)
    }
  })

  it('sizes the lens to its share of the canvas, measured to the outer edge of the stroke', () => {
    const a = asset('android-icon-foreground.png')
    const p = markPlacement(a)
    expect(p.outerRadius * 2).toBeCloseTo(a.size * a.lensShare, 6)
    // The stroke scales with the drawing, so its outer edge sits half a stroke beyond the lens radius.
    expect(p.outerRadius).toBeCloseTo((BRAND_MARK.lens.r + a.strokeWidth / 2) * p.scale, 6)
  })

  it('keeps the launcher foreground, glow included, inside Android’s adaptive-icon safe circle', () => {
    const a = asset('android-icon-foreground.png')
    const p = markPlacement(a)
    expect(p.outerRadius + p.glowReach).toBeLessThanOrEqual((a.size * ADAPTIVE_SAFE_SHARE) / 2)
  })

  it('keeps the themed (monochrome) icon the same size as the foreground, so the two line up', () => {
    expect(markPlacement(asset('android-icon-monochrome.png')).outerRadius).toBeCloseTo(
      markPlacement(asset('android-icon-foreground.png')).outerRadius,
      6,
    )
  })

  it('keeps the notification icon inside the live area of the 24 dp status-bar icon', () => {
    const a = asset('notification-icon.png')
    const p = markPlacement(a)
    expect(p.outerRadius * 2).toBeLessThanOrEqual(a.size * NOTIFICATION_LIVE_SHARE)
  })

  it('keeps the splash mark, glow included, inside the 192 dp circle Android 12+ shows', () => {
    const a = asset('splash-icon.png')
    const p = markPlacement(a)
    const dpPerPx = SPLASH_IMAGE_WIDTH_DP / a.size
    expect((p.outerRadius + p.glowReach) * 2 * dpPerPx).toBeLessThanOrEqual(SPLASH_SAFE_DP)
    // Glow included, it also fits inside its own image, so nothing is clipped at the edge.
    expect(p.outerRadius + p.glowReach).toBeLessThanOrEqual(a.size / 2)
  })
})

describe('assetSvg', () => {
  it('draws the shared geometry: the lens circle and the three scan lines', () => {
    const svg = assetSvg(asset('icon.png'))
    expect(svg).toContain(`r="${BRAND_MARK.lens.r}"`)
    expect(svg).toContain(`d="${BRAND_MARK.lines}"`)
    expect(svg).toContain(`width="1024" height="1024"`)
  })

  it('fills the full icon edge to edge with the ground colour', () => {
    expect(assetSvg(asset('icon.png'))).toMatch(new RegExp(`<rect width="1024" height="1024" fill="${colors.ground}"`))
  })

  it('makes the notification and monochrome icons a white silhouette on transparent, as Android requires', () => {
    for (const file of ['notification-icon.png', 'android-icon-monochrome.png']) {
      const svg = assetSvg(asset(file))
      expect(svg).not.toContain('<rect')
      expect(svg).not.toContain('<filter')
      expect(new Set(paints(svg))).toEqual(new Set(['#FFFFFF']))
    }
  })

  it('paints the colour assets only in the accent, with a glow of the same colour', () => {
    for (const file of ['icon.png', 'android-icon-foreground.png', 'splash-icon.png']) {
      const svg = assetSvg(asset(file))
      const used = new Set(paints(svg).filter((p) => p !== colors.ground.toUpperCase()))
      expect(used).toEqual(new Set([colors.accent.toUpperCase()]))
      expect(svg).toContain('<filter')
    }
  })
})
