import type { AppIdentity } from '@wallet-ui/react-native-kit'

import { WORKER_HOST, WORKER_ORIGIN } from '@/lib/env'

/**
 * Who the wallet app says is asking when the person approves a connection or a sign-in.
 *
 * The uri is the live Worker's https origin, not the app's own tokenxray:// scheme: a wallet can check an https
 * origin through Digital Asset Links (the Worker's /.well-known/assetlinks.json names this app's package and signing
 * certificate), and can show the request as coming from a verified app. It stays the live Worker even when
 * EXPO_PUBLIC_API_URL points the app at a local one, since only the live Worker vouches for the app. The icon is
 * relative to the uri; the Worker serves it at /icon.png.
 */
export const APP_IDENTITY: AppIdentity = { icon: 'icon.png', name: 'Token X-ray', uri: WORKER_ORIGIN }

/** The identity's origin, which Sign In With Solana's `uri` names too, so the request and the identity agree. */
export const APP_ORIGIN = WORKER_ORIGIN

/** Sign In With Solana's domain: the identity's host, so the site named in what the person signs is the one checked. */
export const APP_DOMAIN = WORKER_HOST
