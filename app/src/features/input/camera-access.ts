/** The part of a permission answer the scan screen needs (expo's PermissionResponse has these fields). */
export type CameraPermission = { granted: boolean; status: 'granted' | 'denied' | 'undetermined'; canAskAgain: boolean }

/**
 * What the scan screen shows:
 *  - checking: the answer isn't in yet (a frame or two)
 *  - ask: not decided yet, or Android will still show its prompt: explain, then "Allow camera"
 *  - denied: Android won't ask again, so only Settings can turn it on
 *  - granted: the camera
 */
export type CameraAccess = 'checking' | 'ask' | 'denied' | 'granted'

export function cameraAccess(permission: CameraPermission | null): CameraAccess {
  if (permission === null) {
    return 'checking'
  }
  if (permission.granted) {
    return 'granted'
  }
  return permission.status === 'denied' && !permission.canAskAgain ? 'denied' : 'ask'
}
