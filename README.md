# Token X-ray

A native Android app that checks a Solana token for red flags and explains what it found in plain words.

## What it does

Token X-ray looks at a Solana token before you trade it. It runs up to 11 checks on CoinGecko's on-chain data:

- Can the creator print more?
- Can the creator freeze your tokens?
- Can you sell it?
- Is there real money behind it?
- How old is it?
- Do a few wallets own most of it?
- Does the creator hold a lot?
- Are people dumping it?
- Is the liquidity locked? (only for young pools)
- GeckoTerminal trust score
- Community reports

Each answer comes in plain words, with the number behind it and where that number came from. The result opens with
what the checks found, such as "3 red flags, and 1 thing to watch, 2 we couldn't check", rather than a single
score. Every
result says "Not financial advice."

There are three ways to check a token:

- **Share.** Share a link or a message from any app to Token X-ray. It finds the token address in plain text, in
  `solana:` links, and in links from DexScreener, GeckoTerminal, Birdeye, pump.fun, Solscan and Jupiter. If the text
  holds more than one address, it asks which one you meant.
- **Scan.** Scan a QR code with the camera.
- **Paste.** Paste an address or a link on the Check tab.

**Watch.** Watch up to 10 tokens. Android checks them in the background, at most every 15 minutes. The app sends an
alert on the phone when liquidity or price has fallen by 30% or more since the last check, or when a new red flag
appears. Tapping the alert opens that token's check.

**My wallet.** Sign in with your wallet app, and Token X-ray reads the tokens the wallet holds. It checks the 10
most valuable and lists them riskiest first. A token whose trading pools CoinGecko totals at under $1,000 gets no
price here, so it can't take one of those checks. Tap any other token to check it. You can also check any wallet
address without signing in. That address isn't saved.

## Try it (APK)

1. Download the APK from the [latest release](../../releases/latest).
2. Install it on an Android phone or emulator running Android 7.0 or later (API 24, the APK's minimum). It was
   tested on an Android 16 emulator. You may need to allow installs from your browser or file manager.

To try sign-in without a real wallet, install Solana Mobile's Fake Wallet (`fakewallet-v1-release.apk` from the
[Mobile Wallet Adapter releases](https://github.com/solana-mobile/mobile-wallet-adapter/releases)). An empty wallet
is fine: My wallet then says the wallet has no tokens yet, and you can still check any address.

## How Coingecko API is used

The app never calls CoinGecko itself. It calls our Cloudflare Worker (`worker/`), which holds the key and calls the
CoinGecko API's on-chain (GeckoTerminal) endpoints. Paths are relative to `https://pro-api.coingecko.com/api/v3`, or
`https://api.coingecko.com/api/v3` with a Demo key:

| Endpoint (Solana network)                                                                                  | Used for                                                                      |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /onchain/networks/solana/tokens/{address}/info`                                                       | Mint and freeze authority, honeypot flag, holders, creator holding, GT score |
| `GET /onchain/networks/solana/tokens/{address}/pools?include=dex&include_gt_community_data=true`          | Pools, their age and trades, community reports                                |
| `GET /onchain/simple/networks/solana/token_price/{addresses}?include_24hr_price_change=true&include_total_reserve_in_usd=true` | Price, 24h change and total liquidity, up to 30 tokens per call |
| `GET /onchain/networks/solana/pools/{pool}?include_volume_breakdown=true`                                  | The main pool's locked liquidity (token checks only)                          |
| `GET /onchain/networks/solana/tokens/{address}`                                                            | Name and symbol, only when `info` has none                                    |
| `GET /onchain/networks/solana/pools/{address}?include=base_token`                                          | Turns a pool address (for example a DexScreener link) into its token          |

- **The key lives only in the Worker**, as the secret `CG_API_KEY`. It is never in the app or in git. The live
  Worker uses a Demo key, so it also sets `CG_BASE_URL` and `CG_KEY_HEADER`.
- **Without a key**, or if CoinGecko rejects it, the Worker falls back to the same calls on the public GeckoTerminal
  API.
- **Caching:**
  - A token check is kept for 60 s. A "not found" answer is kept too. A check with missing sections is never kept.
  - For watchlist and wallet checks, each token's report is kept for 15 minutes ("not found" for 60 s). Prices
    are fetched fresh on every check.
  - The cache is in the Worker's memory, plus Cloudflare's edge cache when the Worker runs on a custom domain.
- **Rate limits:**
  - Our own limit is 60 requests a minute per IP. A watchlist or wallet check costs one unit per token. A price
    lookup costs one unit per 30 tokens.
  - CoinGecko's limit: the live Worker's Demo key allows 30 calls a minute, shared by everyone who uses it.
  - With nothing cached, a token check makes about 4 calls, or about 8 for a pool link, which is first tried as a
    token. A watchlist or wallet check of 10 tokens makes 21: one price call, then 2 per token. These checks skip
    the main pool's lock lookup, because the lock check is never a red flag. My wallet adds one price call per 30
    tokens it prices. A token report kept from the last 15 minutes costs no calls.
  - So one wallet check fits in a minute, but a few at the same moment can use up the key. CoinGecko then answers
    429, the app gets a 429 with `Retry-After: 30`, and it says there are too many checks right now.
  - Every upstream call times out after 6 s.
- **Attribution:** every screen that shows this data carries "On-chain data powered by GeckoTerminal", linked to
  [geckoterminal.com](https://www.geckoterminal.com).

## How Solana Mobile is used

- **Mobile Wallet Adapter**, through [`@wallet-ui/react-native-kit`](https://wallet-ui.dev/). My wallet connects to
  any wallet app on the phone that supports the protocol.
- **Sign In With Solana.** Connecting and signing in are one step: the wallet shows the request, and the person picks
  an account and approves. The request says "Signing in cannot move your funds", and the app never asks to sign a
  transaction. If the person declines, the wallet is not asked a second time.
- **Fake Wallet** works end to end, including a fresh install with an empty wallet.
- **App identity.** The app identifies itself to wallets by an https origin, the Worker's
  (`https://token-xray.xray-worker.workers.dev`), with an icon the Worker serves at `/icon.png`. The Sign In With
  Solana request names the same origin: its `uri` is that origin and its `domain` that host. The Worker also serves
  `/.well-known/assetlinks.json` (Digital Asset Links) for the release signing certificate, so a wallet can check
  that a request really comes from this app.
- **Holdings over RPC.** The app reads the wallet's SPL Token and Token-2022 balances straight from Solana mainnet
  RPC (`getTokenAccountsByOwner`). The wallet's address goes only to that RPC endpoint; the Worker sees only token
  addresses.
- **Share intent.** The app is a target in Android's share sheet for text and links, so a token link shared from a
  chat opens its check directly. This works even when the app was not running.
- **Seeker.** When the signed-in wallet holds the Seeker Genesis Token, My wallet shows a Seeker badge
  ([`@solana-mobile/skr-genesis-token`](https://www.npmjs.com/package/@solana-mobile/skr-genesis-token)). If the
  wallet has a primary `.skr` name, it shows that name
  ([`@solana-mobile/skr-domain`](https://www.npmjs.com/package/@solana-mobile/skr-domain)).

## Run it yourself

You need Node, JDK 17, and the Android SDK (`ANDROID_HOME`). Use the Node version in `.nvmrc` (26.14.0, the one
this was tested on); the tools run on 22.18 or later, 24.3 or later, or 26 or later, not 23 or 25. This is a
monorepo:

- `app/`: the Expo / React Native app;
- `worker/`: the Cloudflare Worker;
- `shared/`: the address parser and the check engine, used by both.

```bash
npm install                # shared and worker (npm workspaces)
npm --prefix app install   # the app has its own lockfile

npm test                   # every test: shared, worker and app
npm run typecheck          # tsc, strict
npm run lint               # eslint and expo lint
```

**Worker** (from [`worker/.dev.vars.example`](worker/.dev.vars.example)):

```bash
cd worker
cp .dev.vars.example .dev.vars   # leave CG_API_KEY empty to use the public GeckoTerminal API
npm run dev                      # wrangler dev on http://localhost:8787
```

To deploy your own Worker, run `npx wrangler secret put CG_API_KEY`, then `npm run deploy`. A Demo key also needs
`CG_BASE_URL` and `CG_KEY_HEADER`, as shown in the example file.

**App** (from [`app/.env.example`](app/.env.example)):

```bash
cd app
cp .env.example .env   # optional: empty values use the live Worker and the public mainnet RPC
npm run android        # builds the development app and installs it on a connected device or emulator
```

To use a local Worker, set `EXPO_PUBLIC_API_URL=http://localhost:8787` and run `adb reverse tcp:8787 tcp:8787`. This
works in the development app only: release builds refuse plain http.
`npm run assets:brand` re-renders the icons, the splash and the Worker's identity icon from the brand mark.

**Release build:**

```bash
cd app
npx expo prebuild -p android --no-install
cd android
./gradlew app:assembleRelease
# app/android/app/build/outputs/apk/release/app-release.apk
```

The release build is signed with the upload key when four Gradle properties are set, for example in
`~/.gradle/gradle.properties`:

- `TOKENXRAY_UPLOAD_STORE_FILE`
- `TOKENXRAY_UPLOAD_STORE_PASSWORD`
- `TOKENXRAY_UPLOAD_KEY_ALIAS`
- `TOKENXRAY_UPLOAD_KEY_PASSWORD`

With none of them set, it is signed with the debug key, so anyone can build it. With only some set, the build stops
and names the missing ones.

To fill the Worker's `ANDROID_CERT_SHA256` variable in `worker/wrangler.toml`, used for the Digital Asset Links file:

1. Run `./gradlew app:signingReport` (in `app/android`).
2. Check that the `release` variant shows `Config: release`. `Config: debug` means the build would use the public
   debug key, whose fingerprint the Worker refuses.
3. Copy that variant's SHA-256 into `ANDROID_CERT_SHA256`.

## Screenshots

From the release build on an Android 16 emulator. The alert was set off with the Watchlist's demo switch (long-press
the Watchlist title, then "Simulate a liquidity drop" and "Check now").

| A token check | A watchlist alert | My wallet | First launch |
| --- | --- | --- | --- |
| ![A token check: ZEUS has 3 red flags, and the first checks explain each one](docs/screenshots/result-red-flags.png) | ![The alert "ZEUS: liquidity fell 67%" over the Watchlist](docs/screenshots/watchlist-alert.png) | ![My wallet checking a public wallet: 1 of its 10 most valuable tokens has a red flag](docs/screenshots/my-wallet.png) | ![Onboarding: a second opinion on any Solana token](docs/screenshots/onboarding.png) |

## Security

**No key in the app or in git.**

- The CoinGecko key exists only as the Worker secret `CG_API_KEY`. The app only knows the Worker's URL.
- The only env files in git are `app/.env.example` and `worker/.dev.vars.example`.
- A scan of the full git history found no key-shaped values.
- A scan of the release APK's strings found no CoinGecko host and no key header.

**Least-privilege manifest.** The release APK asks for 9 permissions:

| Permission                                                   | Why                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `CAMERA`                                                     | The QR scanner. Asked for only when you open Scan.                              |
| `INTERNET`                                                   | The Worker and Solana RPC.                                                      |
| `ACCESS_NETWORK_STATE`                                       | The background watch check waits until there is a network.                      |
| `POST_NOTIFICATIONS`                                         | Watch alerts. Android 13 and later asks you first.                              |
| `RECEIVE_BOOT_COMPLETED`                                     | Schedules the watch check and alerts again after a restart.                     |
| `WAKE_LOCK`                                                  | Keeps the phone awake while the background check runs (WorkManager).            |
| `FOREGROUND_SERVICE`                                         | Required by WorkManager, which runs the background check.                       |
| `VIBRATE`                                                    | Lets an alert vibrate on Android 7, which has no notification channels.         |
| `com.chsidev.tokenxray.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Added by AndroidX. It keeps the app's own broadcast receivers private.      |

Twenty permissions that the template and the libraries would otherwise add are removed:

- push messaging (Firebase Cloud Messaging), along with its exported receiver and services;
- storage;
- the Play install referrer;
- 16 launcher-badge permissions.

The app never asks for the microphone.

**Backups and network:**

- `android:allowBackup` is `false`, so the watchlist and the wallet session never leave the phone in a backup.
- The release app allows no cleartext (http) traffic. It targets Android 16 and has no network security config that
  would allow it.
- The app is native only, with no web views.

**Worker limits:**

- 60 requests a minute per IP, weighted as described above. `/health` is the only route that is not limited.
- Routes match exactly. Anything else is a 404, with no CORS headers.
- Addresses must be valid Solana addresses, or the request is refused before any upstream call.
- Request bodies:
  - must be JSON;
  - are capped at 8 KB, even without a `Content-Length`;
  - hold at most 10 addresses for a watchlist check, or 100 for a price lookup.
- Errors never include upstream details.
- The Worker logs one line per request: the route, the status and the time. It never logs an address or an IP.

**Scans:**

- Semgrep 1.189.0 found 0 findings in the 152 source files of `worker/src`, `app/src`, `app/plugins` and
  `shared/src`, as of commit `403bc25`, the code of release v1.0.0. It ran the `p/javascript`, `p/typescript`,
  `p/react`, `p/nodejs`, `p/secrets` and `p/owasp-top-ten` rulesets.
- `npm audit --omit=dev`, run on 2026-12-10 (UTC) against the v1.0.0 lockfiles:
  - at the root (shared and worker): 0 vulnerabilities;
  - in `app/`: 7 moderate and no high or critical. They all come from two packages, each counted again in the
    packages that depend on it:
    - `minimatch`, under `@expo/fingerprint`, a build-time tool that is not in the app;
    - `css-what`, under the optional CSS parser of `react-native-svg` (`react-native-svg/css`). The app never
      imports that parser: it draws only built-in shapes, so that code is not in the app.

**Privacy:**

- We run no accounts and no analytics of our own.
- Kept on the phone only:
  - your recent checks;
  - your watchlist;
  - the wallet sign-in, until you disconnect.
- Wallet addresses you enter to check aren't saved.
- What leaves the phone:
  - Token addresses go to the Worker.
  - Your wallet address goes only to the Solana RPC endpoint, to read balances, the Seeker Genesis Token and `.skr`
    name.
  - CoinGecko sees the Worker, not your phone.
- The QR scanner uses Google's ML Kit barcode scanning, which sends anonymous usage logs to Google.

## Built during the hackathon

All of this work is in this repo's history, which starts on 2026-12-09 with commit `5a700a8` ("docs: add Token
X-ray design and implementation plan"). That follows the hackathon's rule that work starts on or after 1 Dec 2026.
The app was scaffolded from Solana Mobile's public `expo-kit-wallet` template, in commit `933de8e`.
