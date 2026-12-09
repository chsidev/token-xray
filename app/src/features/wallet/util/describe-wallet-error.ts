import { formatError } from '@/features/wallet/util/format-error'

/** MWA's code when no installed app handles the `solana-wallet:` hand-off. */
export const WALLET_NOT_FOUND = 'ERROR_WALLET_NOT_FOUND'

// MWA's JSON-RPC code when the person declines in the wallet app (ERROR_AUTHORIZATION_FAILED).
const MWA_AUTHORIZATION_DECLINED = '-1'

export type WalletErrorKind = 'no_wallet' | 'cancelled' | 'failed'

export type WalletError = Readonly<{ body: string; kind: WalletErrorKind; title: string }>

// Friendly, actionable copy. None of these are the person's fault, so none of them read as an error.
const copy: Record<WalletErrorKind, { body: string; title: string }> = {
  cancelled: {
    body: "Nothing was shared. Tap Connect wallet when you're ready.",
    title: 'Sign-in cancelled',
  },
  failed: {
    body: "Your wallet app didn't finish the request. Open it once, then try again.",
    title: "Sign-in didn't finish",
  },
  no_wallet: {
    body: 'Install a Solana wallet app, such as Phantom or Solflare, then tap Connect wallet again.',
    title: 'No wallet app found',
  },
}

export function describeWalletError(error: unknown): WalletError {
  const kind = classifyWalletError(error)

  return { kind, ...copy[kind] }
}

function classifyWalletError(error: unknown): WalletErrorKind {
  const code = getErrorCode(error)
  const message = formatError(error)

  // MWA found no app that handles the `solana-wallet:` intent.
  if (code === WALLET_NOT_FOUND || message.includes('no installed wallet')) {
    return 'no_wallet'
  }

  if (
    // The person backed out of the wallet picker or the wallet app...
    code === 'ERROR_ASSOCIATION_CANCELLED' ||
    code === 'Session not established: Local association cancelled by user' ||
    message.includes('CancellationException') ||
    message.includes('cancelled by user') ||
    // ...or declined the request inside it.
    code === MWA_AUTHORIZATION_DECLINED
  ) {
    return 'cancelled'
  }

  return 'failed'
}

function getErrorCode(error: unknown) {
  if (error !== null && typeof error === 'object' && 'code' in error) {
    return String(error.code)
  }

  return ''
}
