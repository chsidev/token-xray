/**
 * The app's https identity. The app tells wallets it is this Worker's origin (Mobile Wallet Adapter identity and the
 * Sign In With Solana domain). A wallet can check that claim through Digital Asset Links: this origin's
 * /.well-known/assetlinks.json names the Android app, by package and signing certificate, that may speak for it.
 */

/** The Android package app.json builds. */
export const ANDROID_PACKAGE = 'com.chsidev.tokenxray';

/** A SHA-256 certificate fingerprint as keytool and `gradlew signingReport` print it: 32 hex bytes, colon-separated. */
const FINGERPRINT = /^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/;

/**
 * The React Native template's debug.keystore, which every Expo and React Native project ships, so anyone can sign
 * with it. A release that fell back to it must never be vouched for.
 */
const RN_DEBUG_CERT = 'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';

export type AssetLinks = [
  {
    relation: ['delegate_permission/common.handle_all_urls'];
    target: { namespace: 'android_app'; package_name: string; sha256_cert_fingerprints: string[] };
  },
];

export class InvalidCertConfig extends Error {
  constructor() {
    super('ANDROID_CERT_SHA256 holds a value that is not a SHA-256 fingerprint of a private signing key');
    this.name = 'InvalidCertConfig';
  }
}

/**
 * The Digital Asset Links statement for the certs in `ANDROID_CERT_SHA256` (comma-separated), each listed once and
 * upper-cased. Null when none is configured: an empty list would tell wallets that no app may speak for this site.
 * Throws InvalidCertConfig on a malformed entry, rather than publish a statement no app could match, and on the public
 * React Native debug key, rather than vouch for an app anyone could sign.
 */
export function assetLinks(certs: string | undefined): AssetLinks | null {
  const fingerprints = (certs ?? '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => c !== '');
  if (fingerprints.length === 0) return null;
  if (!fingerprints.every((c) => FINGERPRINT.test(c) && c !== RN_DEBUG_CERT)) throw new InvalidCertConfig();
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: [...new Set(fingerprints)] },
    },
  ];
}
