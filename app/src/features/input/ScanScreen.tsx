import { useCameraPermissions } from 'expo-camera'
import { useEffect } from 'react'
import { AppState, Linking } from 'react-native'

import { cameraAccess } from '@/features/input/camera-access'
import { QrScanner } from '@/features/input/QrScanner'
import { useGoBack } from '@/features/shell/use-go-back'
import { Button } from '@/theme/components/Button'
import { EmptyState } from '@/theme/components/EmptyState'
import { Screen } from '@/theme/components/Screen'
import { TopBar } from '@/theme/components/TopBar'

/** The same words as the permission text in app.json. */
const CAMERA_PURPOSE = 'Token X-ray uses the camera only to read token QR codes.'

/** Reads a token's QR code. Until the camera is allowed it explains why it's needed and how to allow it. */
export function ScanScreen() {
  const goBack = useGoBack()
  const [permission, requestPermission, getPermission] = useCameraPermissions()
  const access = cameraAccess(permission)

  // Back from Settings: read the answer again, so turning the camera on there takes effect straight away.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        getPermission().catch(() => undefined)
      }
    })
    return () => subscription.remove()
  }, [getPermission])

  if (access === 'granted') {
    return <QrScanner onClose={goBack} />
  }

  return (
    <Screen
      contentClassName="justify-center"
      edges={['top', 'bottom']}
      footer={
        <Button icon="paste" onPress={goBack} variant="secondary">
          Paste an address instead
        </Button>
      }
      header={<TopBar action="close" onAction={goBack} title="Scan a QR code" />}
      scroll={false}
    >
      {access === 'ask' ? (
        <EmptyState
          actions={
            <Button icon="camera" onPress={() => requestPermission().catch(() => undefined)}>
              Allow camera
            </Button>
          }
          body={`${CAMERA_PURPOSE} Nothing is recorded or saved.`}
          icon="camera"
          title="Scan with your camera"
        />
      ) : access === 'denied' ? (
        <EmptyState
          actions={
            <Button
              accessibilityHint="Opens this app's page in Android Settings."
              onPress={() => Linking.openSettings().catch(() => undefined)}
            >
              Open settings
            </Button>
          }
          body={`${CAMERA_PURPOSE} To scan, turn on camera access for Token X-ray in Settings.`}
          icon="camera"
          title="Camera access is off"
        />
      ) : null}
    </Screen>
  )
}
