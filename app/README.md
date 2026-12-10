# Token X-ray (Android app)

Scaffolded from the Solana Mobile `expo-kit-wallet` template (`npx solana-mobile@latest create`); see [LICENSE](LICENSE).

The Android app for Token X-ray: paste or scan a Solana token and see its red flags in plain words. It signs in
with your wallet app through Mobile Wallet Adapter (Sign In With Solana) and never asks to sign a transaction.

## Stack

- [Expo](https://expo.dev) development build, [Expo Router](https://docs.expo.dev/router/introduction/) (routes in
  `src/app`, features in `src/features`)
- [@wallet-ui/react-native-kit](https://wallet-ui.dev/) and [@solana/kit](https://www.solanakit.com/) for Mobile
  Wallet Adapter and RPC, fixed to Solana mainnet
- [Uniwind](https://uniwind.dev/) (Tailwind for React Native) with our own tokens in `src/global.css`, mirrored for
  JS in `src/theme/tokens.ts`, and our own components in `src/theme/components`
- `@xray/shared` (`../shared`): the address parser and verdict engine, shared with the Worker

## Run it

Needs Node 20+, JDK 17 and the Android SDK (`ANDROID_HOME`). Check the machine with
`npx solana-mobile@latest doctor`.

```bash
cd app
npm install
cp .env.example .env   # then fill in the values you need (see below)
npm run android        # builds the dev client, installs it on the connected device or emulator, starts Metro
```

This app uses native modules, so it runs as a development build, not in Expo Go. Signing in needs a wallet app
that supports Mobile Wallet Adapter on the device (for testing, Solana Mobile's Fake Wallet).

Building on Windows: `plugins/with-short-cmake-object-paths.js` keeps native object paths under the 260-character
limit of the SDK's ninja, so the build works from an ordinary checkout path.

| Variable                     | Used for                                         | Default                               |
| ---------------------------- | ------------------------------------------------ | ------------------------------------- |
| `EXPO_PUBLIC_SOLANA_RPC_URL` | Mainnet RPC for wallet reads                     | `https://api.mainnet-beta.solana.com` |
| `EXPO_PUBLIC_API_URL`        | The Token X-ray Worker (holds the CoinGecko key) | the live Worker                       |

## Checks

```bash
npm run typecheck    # tsc --noEmit
npm run lint:check   # expo lint
npm run format:check # prettier
```

From the repo root, `npm run typecheck` and `npm run lint` also cover this app.
