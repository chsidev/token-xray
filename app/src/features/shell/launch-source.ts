/** What started this run of the app: the home-screen icon, a share from another app, or a tap on a watch alert. */
export type LaunchSource = 'launcher' | 'share' | 'alert'

/**
 * Names the launch from what was waiting to be handled when the app started. Anything waiting means the person
 * came for something specific, so it is never read as a plain launch.
 */
export function launchSource({
  alertPending,
  sharePending,
}: {
  alertPending: boolean
  sharePending: boolean
}): LaunchSource {
  if (sharePending) {
    return 'share'
  }
  return alertPending ? 'alert' : 'launcher'
}
