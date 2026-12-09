import { isSolanaAddress } from '@xray/shared'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** The notification inside a tap response, or null when the response isn't shaped like one. */
function notificationOf(response: unknown): Record<string, unknown> | null {
  return isObject(response) && isObject(response.notification) ? response.notification : null
}

/**
 * The token a tapped alert is about, or null. The address is checked like any other input before it is routed,
 * so a notification can only ever open a token's X-ray.
 */
export function alertAddress(response: unknown): string | null {
  const request = notificationOf(response)?.request
  const content = isObject(request) ? request.content : null
  const data = isObject(content) ? content.data : null
  const address = isObject(data) ? data.address : null
  return typeof address === 'string' && isSolanaAddress(address) ? address : null
}

/** Tells one tap from another: the notification's id and when it was shown. */
function tapKey(response: unknown): string {
  const notification = notificationOf(response)
  const request = notification?.request
  const id = isObject(request) ? request.identifier : null
  return `${String(id)}@${String(notification?.date)}`
}

/**
 * Turns notification taps into `open(address)`. On a cold start the same tap can arrive twice (as the launch
 * response and through the listener); it opens one screen. Returns whether this call opened one.
 */
export function createAlertTapHandler(open: (address: string) => void): (response: unknown) => boolean {
  const handled = new Set<string>()
  return (response) => {
    const address = alertAddress(response)
    const key = tapKey(response)
    if (address === null || handled.has(key)) {
      return false
    }
    handled.add(key)
    open(address)
    return true
  }
}
