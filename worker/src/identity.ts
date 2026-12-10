/**
 * The app's https identity. The app tells wallets it is this Worker's origin (Mobile Wallet Adapter identity and the
 * Sign In With Solana domain). A wallet can check that claim through Digital Asset Links: this origin's
 * /.well-known/assetlinks.json names the Android app, by package and signing certificate, that may speak for it.
 */

/** The Android package app.json builds. */
export const ANDROID_PACKAGE = 'com.chsidev.tokenxray';

/** A SHA-256 certificate fingerprint as keytool and `gradlew signingReport` print it: 32 hex bytes, colon-separated. */
const FINGERPRINT = /^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/;

export type AssetLinks = [
  {
    relation: ['delegate_permission/common.handle_all_urls'];
    target: { namespace: 'android_app'; package_name: string; sha256_cert_fingerprints: string[] };
  },
];

export class InvalidCertConfig extends Error {
  constructor() {
    super('ANDROID_CERT_SHA256 holds a value that is not a SHA-256 fingerprint');
    this.name = 'InvalidCertConfig';
  }
}

/**
 * The Digital Asset Links statement for the certs in `ANDROID_CERT_SHA256` (comma-separated), each listed once and
 * upper-cased. Null when none is configured: an empty list would tell wallets that no app may speak for this site.
 * Throws InvalidCertConfig on a malformed entry rather than publish a statement no app could match.
 */
export function assetLinks(certs: string | undefined): AssetLinks | null {
  const fingerprints = (certs ?? '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => c !== '');
  if (fingerprints.length === 0) return null;
  if (!fingerprints.every((c) => FINGERPRINT.test(c))) throw new InvalidCertConfig();
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: [...new Set(fingerprints)] },
    },
  ];
}
