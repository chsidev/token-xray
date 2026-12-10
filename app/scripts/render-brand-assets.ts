/*
 * Renders the app icon, adaptive icon layers, notification icon and splash image from the in-app mark, and the
 * smaller identity icon the Worker serves to wallets.
 *   npm run assets:brand      (from app/)
 * Writes assets/images/*.png and ../worker/src/icon.png. Re-run after changing src/theme/brand-mark.ts or
 * scripts/brand-art.ts, then run `npx expo prebuild -p android` so the native resources pick them up, and redeploy
 * the Worker for the identity icon.
 */
import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { assetSvg, BRAND_ASSETS, IDENTITY_ICON } from './brand-art.ts'

const outDir = new URL('../assets/images/', import.meta.url)

for (const asset of [...BRAND_ASSETS, IDENTITY_ICON]) {
  const png = new Resvg(assetSvg(asset), { fitTo: { mode: 'width', value: asset.size } }).render().asPng()
  const target = new URL(asset.file, outDir)
  writeFileSync(target, png)
  console.log(`${asset.file}  ${asset.size}×${asset.size}  ${png.length} bytes  -> ${fileURLToPath(target)}`)
}
