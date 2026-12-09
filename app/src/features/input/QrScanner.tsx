import type { Candidate } from '@xray/shared'
import { CameraView, type BarcodeScanningResult } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View, type LayoutRectangle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'

import { resolveText } from '@/features/input/candidate-action'
import { PickCandidateSheet } from '@/features/input/PickCandidateSheet'
import { createScanGate } from '@/features/input/scan-gate'
import { Button } from '@/theme/components/Button'
import { Icon } from '@/theme/components/Icon'
import { IconButton } from '@/theme/components/IconButton'
import { Text } from '@/theme/components/Text'
import { TopBar } from '@/theme/components/TopBar'
import { cx } from '@/theme/cx'
import { colors, radii, SCRIM_OPACITY, space, status } from '@/theme/tokens'

const NOTHING_FOUND = 'No Solana token address found in that QR code.'
const CAMERA_FAILED = "The camera didn't start. Close this and try again, or paste an address instead."
/** How long "nothing found" stays up after the code that caused it. */
const MESSAGE_MS = 4000

const corners = [
  'left-0 top-0 rounded-tl-2xl border-l-[3px] border-t-[3px]',
  'right-0 top-0 rounded-tr-2xl border-r-[3px] border-t-[3px]',
  'bottom-0 left-0 rounded-bl-2xl border-b-[3px] border-l-[3px]',
  'bottom-0 right-0 rounded-br-2xl border-b-[3px] border-r-[3px]',
]

type Size = { height: number; width: number }

/** The screen, dimmed everywhere except a rounded square hole where the viewfinder sits. */
function maskPath({ height, width }: Size, hole: LayoutRectangle | null): string {
  const outside = `M0 0H${width}V${height}H0Z`
  if (hole === null) {
    return outside
  }
  const { x, y } = hole
  const s = hole.width
  const r = radii['2xl']
  return (
    `${outside}M${x + r} ${y}H${x + s - r}A${r} ${r} 0 0 1 ${x + s} ${y + r}V${y + s - r}` +
    `A${r} ${r} 0 0 1 ${x + s - r} ${y + s}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + s - r}V${y + r}` +
    `A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  )
}

/**
 * The live camera with a viewfinder. A code with one address replaces this screen with its X-ray, several open a
 * sheet to pick from, none says so and keeps scanning. A code held in view counts once.
 */
export function QrScanner({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [gate] = useState(() => createScanGate())
  // Set once a result is opening, so the frames still arriving during the transition are ignored.
  const leaving = useRef(false)
  const [torch, setTorch] = useState(false)
  const [choices, setChoices] = useState<Candidate[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [cameraFailed, setCameraFailed] = useState(false)
  const [size, setSize] = useState<Size>({ height: 0, width: 0 })
  const [area, setArea] = useState<LayoutRectangle | null>(null)
  const [frame, setFrame] = useState<LayoutRectangle | null>(null)
  // The frame sits inside the middle area, so its place on screen is the two offsets added up.
  const hole = area && frame ? { ...frame, x: area.x + frame.x, y: area.y + frame.y } : null

  useEffect(() => {
    if (message === null) {
      return
    }
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  function open(address: string) {
    leaving.current = true
    router.replace({ params: { address }, pathname: '/result/[address]' })
  }

  function onScanned({ data }: BarcodeScanningResult) {
    if (leaving.current || !gate.accept(data, Date.now())) {
      return
    }
    const action = resolveText(data)
    setMessage(action.kind === 'none' ? NOTHING_FOUND : null)
    if (action.kind === 'one') {
      open(action.address)
    } else if (action.kind === 'many') {
      setChoices(action.candidates)
    }
  }

  return (
    <View
      className="flex-1 bg-ground"
      onLayout={(event) => setSize({ height: event.nativeEvent.layout.height, width: event.nativeEvent.layout.width })}
    >
      <CameraView
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        enableTorch={torch}
        facing="back"
        onBarcodeScanned={choices === null ? onScanned : undefined}
        onMountError={() => setCameraFailed(true)}
        style={StyleSheet.absoluteFill}
      />
      <Svg height={size.height} pointerEvents="none" style={StyleSheet.absoluteFill} width={size.width}>
        <Path d={maskPath(size, hole)} fill={colors.ground} fillOpacity={SCRIM_OPACITY} fillRule="evenodd" />
      </Svg>

      <View className="flex-1" style={{ paddingBottom: insets.bottom + space[4], paddingTop: insets.top }}>
        <TopBar
          action="close"
          onAction={onClose}
          right={
            <IconButton
              className={cx(torch && 'bg-accent-soft')}
              color={torch ? colors.accent : colors.ink}
              icon="torch"
              label={torch ? 'Turn off the flashlight' : 'Turn on the flashlight'}
              onPress={() => setTorch((on) => !on)}
            />
          }
          title="Scan a QR code"
        />
        <View className="flex-1 items-center justify-center gap-6 px-5" onLayout={(e) => setArea(e.nativeEvent.layout)}>
          <View
            className="size-70"
            importantForAccessibility="no-hide-descendants"
            onLayout={(e) => setFrame(e.nativeEvent.layout)}
          >
            {corners.map((corner) => (
              <View className={cx('absolute size-12 border-accent', corner)} key={corner} />
            ))}
          </View>
          <View accessibilityLiveRegion="polite" className="min-h-11 max-w-80 justify-center">
            {cameraFailed || message ? (
              <View className="flex-row items-start gap-2">
                <View className="pt-0.5">
                  <Icon color={status.yellow.fg} name="alert" size={16} strokeWidth={2.6} />
                </View>
                <Text className="shrink" tone="yellow" variant="callout">
                  {cameraFailed ? CAMERA_FAILED : message}
                </Text>
              </View>
            ) : (
              <Text className="text-center" tone="ink-2">
                {"Point the camera at a token's QR code."}
              </Text>
            )}
          </View>
        </View>
        <View className="px-5">
          <Button icon="paste" onPress={onClose} variant="secondary">
            Paste an address instead
          </Button>
        </View>
      </View>

      <PickCandidateSheet
        candidates={choices}
        onClose={() => {
          // The code is probably still in view: don't reopen the sheet the moment it closes.
          gate.hold(Date.now())
          setChoices(null)
        }}
        onPick={(address) => {
          setChoices(null)
          open(address)
        }}
        source="qr"
      />
    </View>
  )
}
