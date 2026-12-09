/**
 * Whether alerts can show:
 *  - granted:      yes
 *  - undetermined: the app has not asked yet; the first tap on Watch asks
 *  - denied:       the person said no, turned them off, or Android won't prompt again; Settings is the way back
 */
export type AlertPermission = 'granted' | 'undetermined' | 'denied'

/**
 * Reads Android's answer together with whether this app has asked before. On Android 13+ expo-notifications reports
 * "denied" (with canAskAgain) even before the first request, so the app remembers that it asked.
 */
export function alertPermission(status: { canAskAgain: boolean; granted: boolean }, asked: boolean): AlertPermission {
  if (status.granted) {
    return 'granted'
  }
  return !asked && status.canAskAgain ? 'undetermined' : 'denied'
}
