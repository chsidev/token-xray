# Token X-ray — design

Date: 2026-12-09 · Owner: Chanthai Sihabouth (Earn: https://superteam.fun/earn/t/midaspro, GitHub: chsidev)
Entry for: Long Tail hackathon (CoinGecko API × Superteam), **Seeker Mobile Apps** track.
Hard deadline: submit on Superteam Earn by **2026-12-15 23:59 UTC** (= 16 Dec 06:59 in Laos). Aim to submit by **15 Dec 12:00 UTC**.

## 1. Intent

Win a top-3 place (cash: $3,000 / $2,000 / $1,250 USDC + Seeker phones) in the track with the fewest entries (70 on 9 Dec, vs 198–304 in the other tracks).

The product: before you buy a Solana token, you want to know if it's a trap. Today that means opening five websites. Token X-ray answers in one screen, in plain language, from the place you found the token: you **share** a link from Telegram/X to the app, or **scan** its QR code, or paste an address. You can **watch** a token and get a phone notification if it turns bad (liquidity pulled, holders piling in, sellers dumping).

Who it's for: people on Solana phones who see token tips in chats and social feeds — including people new to crypto, which is the track's lens ("could someone new to crypto use it?").

## 2. What judges score (and how we answer)

| Criterion | Our answer |
|---|---|
| Usefulness: would someone use it next week? | Anyone who sees a token tip and wants a second opinion in 5 seconds. |
| CoinGecko data at work | Every check on screen comes from a CoinGecko onchain endpoint; each shows its number and source. |
| Execution: judges install the APK and run connect + sign | Starts from the official template's working MWA flow; tested with Fake Wallet on the user's phone and an emulator. |
| Solana integration | Sign In With Solana through MWA; reads the connected wallet's (or any address's) holdings onchain and X-rays them. The template's Seeker Genesis Token / .skr display stays in and lights up if a judge uses a Seeker, at no extra work. |
| Design + 3-min demo | Traffic-light verdict, one-sentence explanations, share-sheet flow shown live in the demo. |
| Track lens: only makes sense on a phone | Share-sheet entry, camera QR, background checks + notifications, Seeker badge. |

### Track requirements (verbatim intent, from the Seeker listing, read 9 Dec)
- Scaffold from `npx solana-mobile@latest create` with an official template. Native app (Expo / RN / Kotlin); web apps, PWAs and wrapped web apps are rejected.
- **Working wallet flow:** "the app must connect and sign through Mobile Wallet Adapter or Seeker Connect"; judges "install the APK and run the connect and sign flow themselves". No transaction is required by the text. Our sign flow is **Sign In With Solana** (a signature over a message), which Fake Wallet supports; it must work on a fresh install with an empty wallet.
- CoinGecko key never in the APK (call through our proxy); never committed. App works against devnet or mainnet.
- **Submit:** public GitHub repo; installable APK linked from the README (GitHub release); demo video ≤ 3 min (YouTube/Loom/X, viewable by link) showing the wallet flow on a Seeker, Android device or emulator with Fake Wallet; README with setup steps + `.env.example`, a "How Coingecko API is used" section, a "How Solana Mobile is used" section, 2–4 screenshots/GIFs; CoinGecko data attributed wherever shown.
- **Not considered:** web/PWA apps; wallet flow that fails on judges' install; integrations claimed in the README but not in code; a template with a new skin; mock-ups; leaked keys; one project in several tracks.
- **Bonus:** SKR, Seeker Genesis Token, dApp Store-ready.

## 3. Goals, non-goals, anti-goals

**Goals (must ship):** paste / share / scan → X-ray result screen; verdict engine with plain-language checks; CoinGecko key hidden behind our own proxy; MWA connect + Sign In With Solana; "Check my wallet"; watchlist with background checks and local notifications; correct attribution; release APK on GitHub; README meeting the submission list; demo video.

**Stretch (only if ahead of schedule):** top-holder labels (exclude exchanges/pools from concentration); price sparkline; dApp Store-ready metadata.

**Non-goals:** iOS; Kotlin; server-sent push (Firebase/FCM); AI-written text; portfolio tracking or PnL; chains other than Solana; publishing to the dApp Store; **Buy / swap** (owner has no real-money wallet to demo it; decided 9 Dec); Seeker-specific work (owner's phone is a regular Android; decided 9 Dec).

**Anti-goals (fail even if it "works"):**
- Looks like a reskinned template or Builder Kit recipe.
- Any API key in the APK or the repo.
- README claims something the code doesn't do.
- Reads as financial advice. We never say "safe" or "buy"; we report what we found ("3 red flags").
- A judge with an empty test wallet sees a dead app. The core flow must work with no holdings.

### Quality bar (owner, 9 Dec): "the app should be perfect, UI/UX, security, backend, structure"
Fewer features, each finished to production standard; cut scope before cutting quality.
- **UI/UX:** a real design system (colour, type, spacing, motion tokens), a distinctive look that is not the template's; loading, empty, error and offline states on every screen; plain-language copy; 44 px touch targets; screen-reader labels; tested on the owner's phone.
- **Security:** CoinGecko key only in the Worker secret; Worker is an allow-list (fixed routes, validated base58 input, no pass-through URLs), per-IP rate limit, CORS off for unknown origins, no logging of addresses with IPs; app never requests seed phrases or transaction signatures beyond SIWS; no secrets in git (gitignore + `.env.example`); dependency audit and a Semgrep scan before submission.
- **Backend:** typed request/response contract shared by app and Worker; cache to stay within credits; timeouts and graceful partial results when one upstream call fails; unit tests for parsing and aggregation.
- **Structure:** TypeScript strict; `app/`, `worker/`, `shared/` (verdict engine + types, used by both); verdict engine fully unit-tested; lint + typecheck + tests runnable with one command; small conventional commits.

## 4. Approaches considered (how)

| Decision | Options | Picked | Why |
|---|---|---|---|
| App stack | Expo/React Native template · Kotlin template | **Expo, `expo-kit-wallet` template** | Required to start from an official template; TypeScript is closest to the owner's web skills; this template already wires connect, sign message, SIWS, sign/send tx, Seeker Genesis Token check and .skr name. Kotlin = new language, slower. |
| Key-hiding proxy | Cloudflare Worker · Vercel function | **Cloudflare Worker** | Free, fast, built-in cache to save API credits, KV for later. Needs a free Cloudflare account (owner creates it). |
| Watch alerts | On-device background task + local notification · server push via Expo/Firebase | **On-device** (`expo-background-task`, 15-min minimum, OS decides timing) | No extra accounts. Push is more reliable but costs two accounts and a day. |
| Explanations | Rule-based sentences · LLM | **Rule-based** | Every number traceable, no extra key, no hallucinated claims. |
| APK build | Local Gradle · EAS cloud | **Local** (`npx expo run:android --variant release`) | No queue, no account; EAS stays as fallback if the Windows toolchain fights us. |

These were Claude's calls; the owner handed over the "how".

## 5. Product

### Entry points
1. **Share to Token X-ray** from any app (`expo-share-intent` v9, text/URL).
2. **Scan QR** (`expo-camera` `CameraView`, QR only). Accepts a raw address or a `solana:` URI.
3. **Paste** into the home screen field (auto-detect clipboard on focus is a nice-to-have).

Input parsing: pull a base58 string of 32–44 chars, or recognise URLs from dexscreener.com, geckoterminal.com, birdeye.so, pump.fun, solscan.io, jup.ag. Resolve: try it as a **token** (`/tokens/{addr}/info`); if not found, try it as a **pool** (`/pools/{addr}?include=base_token`) and X-ray the base token. If neither, show "We couldn't find this token on Solana."

### Screens
- **Home:** input field, big "Scan" button, recent checks (stored on device), watchlist, wallet chip (connect / Seeker badge / .skr name).
- **X-ray result:** token header (logo, name, symbol, price, 24h change) → verdict banner → list of checks → "Watch" button → (stretch) "Buy" → attribution footer.
- **My wallet:** after connect + SIWS, list the wallet's SPL tokens (mainnet), each with its verdict badge, riskiest first. Empty wallet → friendly empty state + "check any address" field, so judges still see it work. Budget: one batch price call ranks holdings by USD value; only the top 10 get a full X-ray automatically, the rest on tap (wallets full of airdropped dust must not burn credits).
- **SIWS (Claude's call):** client-side only. It is the required "sign" step and it gates the *My wallet* screen ("prove this is your wallet before we scan it"). The Worker does not verify signatures and has no user auth. The template's demo screens (sign memo, send SOL, airdrop) are removed from the shipped UI; their wiring is reused.
- **Watchlist:** watched tokens, last check time, notification permission prompt.
- **Onboarding (2 screens):** what it does; connect wallet (skippable — core flow works without a wallet).

### Verdict engine (pure TypeScript module, unit-tested)
Each check returns `{status: red|yellow|green|unknown, title, sentence, value, source}`. Verdict banner states counts, not judgements: **"3 red flags"** / **"1 red flag"** (red), **"2 things to watch"** (yellow only), **"No red flags found"** (all green/unknown) — always with "not financial advice" in small print. Unknown (field missing / Beta data absent) never counts as green; it's shown as "We couldn't check this."

**Issuer-controlled tokens (Claude's call).** USDC, USDT, PYUSD and similar keep mint/freeze authority on purpose; marking them red would make the app look broken on the first token a judge tries. Rule: if the token has a `coingecko_coin_id` **and** (`gt_verified` is true **or** `gt_score` ≥ 80), mint/freeze authority shows **yellow** with "The issuer can freeze or create tokens. This is normal for company-issued tokens like USDC." Otherwise it stays red. No hand-made allowlist (it would read as "we say this one is safe").

Initial checks and thresholds (tune on real tokens on Day 2; thresholds are the builder's call):

| Check (plain title) | Data | Red | Yellow |
|---|---|---|---|
| Can the creator print more? | `info.mint_authority` | not "no" | — |
| Can the creator freeze your tokens? | `info.freeze_authority` | not "no" | — |
| Can you sell it? | `info.is_honeypot` | true | "unknown" |
| Is there real money behind it? | sum `reserve_in_usd` over token pools | < $10k | < $50k |
| How old is it? | oldest major pool `pool_created_at` | < 24 h | < 7 days |
| Do a few wallets own most of it? | `info.holders.distribution_percentage.top_10` | > 50% | > 30% |
| Does the creator hold a lot? | `info.developer_holding_percentage` | > 10% | > 3% |
| Are people dumping it? | top pool `transactions.h1/h24` sells vs buys, `net_buy_volume_usd` | sells > 3× buys (h1) | > 1.5× |
| Is the liquidity locked? | top pool `locked_liquidity_percentage` | — | < 50% |
| GeckoTerminal trust score | `info.gt_score` | < 30 | < 60 |
| Community reports | `community_sus_report` | — | > 0 |

Caveat to show in the "top 10" detail: the share includes exchange and pool wallets. Stretch: with the Analyst key, use `top_holders` labels to exclude them.

### Watch alerts
Watchlist stored on device. Background task (≥15 min, OS-scheduled) calls the proxy's batch endpoint, compares with the last snapshot, and fires a local notification when: liquidity drops ≥ 30%, a check turns red, or price drops ≥ 30% in an hour. Tapping opens the token's X-ray. Demo note: background timing is up to the OS, so the demo uses a hidden "check now" button to trigger the same code path.

## 6. Architecture

```
Phone app (Expo, expo-kit-wallet)          Cloudflare Worker (our proxy)            CoinGecko
  share / scan / paste ──► GET /xray/:addr ──► resolve + fan-out, cache 60 s ──► pro-api.coingecko.com/api/v3/onchain/...
  watchlist task ────────► POST /batch ──────► compact snapshot per token          (key in Worker secret only)
  MWA (Fake Wallet / Seed Vault / Phantom) ◄─► mainnet RPC: holdings, SGT, .skr
```

- **Worker endpoints:** `GET /xray/:address` returns one compact JSON with everything the result screen needs (token, pools summary, top-pool detail with volume breakdown, recent trades summary, holders, security fields). `POST /batch` takes ≤ 20 addresses for the watchlist. `GET /health`.
- **Data source switch:** the Worker reads `CG_BASE_URL` + `CG_KEY_HEADER` + secret `CG_API_KEY`. Until the Analyst key arrives by email, it runs on the keyless GeckoTerminal API (`api.geckoterminal.com/api/v2`, same onchain JSON shape, ~5 calls/min) or a free Demo key. **Unverified assumption to test on Day 0:** the keyless API's paths and fields match the Pro onchain endpoints for `info`, `pools`, `pools/{addr}`, `trades`.
- **Protect the key:** cache responses (Cache API, 60 s), per-IP rate limit, only the endpoints we need (not an open proxy).
- **Key lifetime and budget:** the hackathon Analyst key gives 500k calls/month at 500 RPM and **expires 31 Dec 2026**. Judging runs to the 22 Dec announcement, so the key covers it. After expiry the Worker falls back to the keyless GeckoTerminal source automatically (degraded: Analyst-only extras hidden). Budget per action: one `/xray` ≈ 4–5 upstream calls, cached per token for 60 s; watchlist capped at **10 tokens**, each background run = 1 batch price call + `info` only for tokens whose price/liquidity moved. Cloudflare account is the owner's, free tier (no bill).
- **Endpoints used:** `/onchain/networks/solana/tokens/{a}/info`, `/tokens/{a}/pools`, `/pools/{p}?include_volume_breakdown=true`, `/pools/{p}/trades`, `/onchain/simple/networks/solana/token_price/{a}` (batch), `/tokens/{a}/top_holders` (Analyst, stretch), `/pools/{p}/ohlcv/hour` (sparkline, stretch).
- **Wallet:** cluster **mainnet-beta** for reading holdings (`getTokenAccountsByOwner`), SGT (`@solana-mobile/skr-genesis-token`, mainnet only) and .skr. The template disables mainnet until an RPC URL is set; start with the public mainnet RPC, switch to a free provider key routed through the Worker if rate-limited. SIWS does not depend on cluster.
- **Demo setup:** owner's regular Android phone + Fake Wallet (empty). The demo shows SIWS with Fake Wallet, then *My wallet* in "check any address" mode on a public wallet with real holdings, so the screen is populated without the owner's money.
- **Attribution:** "On-chain data powered by GeckoTerminal" + GeckoTerminal logo (from the CoinGecko brand kit), linked to geckoterminal.com, on the result screen footer and wallet screen.

## 7. Repo layout

```
d:\Work\Superteam\           (git repo → public GitHub repo under chsidev)
  app\          Expo app from `npx solana-mobile@latest create` → expo-kit-wallet
  worker\       Cloudflare Worker (TypeScript, wrangler)
  docs\         this design, plan, demo script
  README.md     submission README
```
`.env.example` in both `app\` and `worker\`; real values never committed.

## 8. Schedule (UTC days)

| Day | Goal | Done when |
|---|---|---|
| 0 · Dec 9–10 | Toolchain (JDK 17, Android Studio/SDK), scaffold `expo-kit-wallet`, dev build on owner's phone, Fake Wallet installed, connect + SIWS work on phone. Worker skeleton deployed on keyless data. | Owner signs in with Fake Wallet on their phone. |
| 1 · Dec 10–11 | Worker `/xray`; verdict engine + tests; X-ray result screen from paste. | Paste a real token → full result screen. |
| 2 · Dec 11–12 | Share intent, QR scan, URL parsing, recent checks, attribution; tune thresholds on ~10 real tokens (good and rugged). | Share from Telegram opens a result. |
| 3 · Dec 12–13 | Watchlist + background task + notifications; My wallet screen; switch Worker to Analyst key. | A watched token fires a notification. |
| 4 · Dec 13–14 | Design polish, onboarding, empty states; stretch items if ahead. | Fresh install on emulator + Fake Wallet passes the judge path. |
| 5 · Dec 14–15 | Release APK → GitHub release; README + screenshots; owner records demo; submit. | Submitted on Earn by 15 Dec 12:00 UTC. |

## 9. What the owner does (can't be done for them)

- Create a free **Cloudflare** account and approve `wrangler login` in the browser (Day 0).
- Install the dev build + **Fake Wallet** on their Android phone (enable "install unknown apps"); keep it separate from any real-money wallet.
- Create the public **GitHub** repo (or let Claude do it via `gh` if signed in).
- Forward/paste the CoinGecko key **into the Worker secret prompt only** — never into chat or files.
- Record the **demo video** on the phone (Claude writes the script) and upload to YouTube/Loom (unlisted is fine).
- Press **Submit** on Earn. Optional: post progress on X tagging @solanamobile @coingecko_api @superteam.

## 10. Left to the builder

Exact thresholds; visual design system (colours, type, icons — must not look like the template); state management and navigation choices within the template's conventions; caching TTLs; how recent checks are stored; error and offline states; test tooling for the verdict engine and Worker.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Windows Android toolchain eats Day 0 | Fall back to EAS cloud build (needs Expo account; free queue can be 90+ min). |
| Holder data is Beta / missing for new tokens | "Couldn't check" state; never treated as green. |
| Background task doesn't fire during demo | Hidden "check now" trigger in demo build. |
| Analyst key email is slow | Keyless/Demo source until it arrives; Analyst-only features are stretch. |
| Competitors build the same idea (it's an example idea) | Win on the share-sheet flow, alerts, plain language and polish. |
