# Token X-ray Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A native Android app (Seeker track) that turns any shared, scanned or pasted Solana token into a plain-language red-flag report from CoinGecko onchain data, with watch alerts and a wallet check, backed by a hardened Cloudflare Worker that holds the API key.

**Architecture:** npm-workspaces monorepo. `shared/` holds the pure TypeScript domain (input parsing, verdict engine, formatting, snapshot diff) used by both sides. `worker/` is a Cloudflare Worker exposing three allow-listed routes that fan out to CoinGecko and return one compact `XrayReport`. `app/` is the Solana Mobile `expo-kit-wallet` template, stripped of its demo screens and rebuilt around the X-ray flows.

**Tech Stack:** TypeScript (strict) · Vitest · Cloudflare Workers + Wrangler · Expo SDK 58 / React Native 0.88 · `@solana/kit` + `@wallet-ui/react-native-kit` (MWA) · expo-share-intent 9 · expo-camera · expo-background-task + expo-notifications · AsyncStorage · @tanstack/react-query.

**Spec:** `docs/superpowers/specs/2026-12-09-token-xray-design.md` (read it first; §2 track requirements and the Quality bar are binding). Visual reference: prototype canvas https://claude.ai/artifact/MxJMYYJa2H6Q48Hd5WgVon (radiograph look: dark ground, one cyan accent, red/amber/mint status colours paired with icon + word).

## Global Constraints

- Deadline: submitted on Earn by 2026-12-15 12:00 UTC (hard stop 23:59 UTC).
- Must scaffold from `npx solana-mobile@latest create` → template `expo-kit-wallet`; native only, no web views of our UI.
- Wallet flow = Sign In With Solana via MWA; must work with Solana Mobile **Fake Wallet** on a fresh install with an empty wallet.
- No API key in the APK or git. CoinGecko key exists only as Worker secret `CG_API_KEY`. `.env.example` / `.dev.vars.example` only.
- Cluster: `mainnet-beta`. RPC from `EXPO_PUBLIC_SOLANA_RPC_URL` (default `https://api.mainnet-beta.solana.com`). Worker URL from `EXPO_PUBLIC_API_URL`.
- Never say "safe" or "buy" in UI copy. Verdict states counts. Every result screen shows "Not financial advice."
- Attribution on every screen showing CoinGecko data: "On-chain data powered by GeckoTerminal", linked to https://www.geckoterminal.com (GeckoTerminal logo from the CoinGecko brand kit when added).
- Check titles (exact): "Can the creator print more?", "Can the creator freeze your tokens?", "Can you sell it?", "Is there real money behind it?", "How old is it?", "Do a few wallets own most of it?", "Does the creator hold a lot?", "Are people dumping it?", "Is the liquidity locked?", "GeckoTerminal trust score", "Community reports".
- Issuer copy (exact): "The issuer can freeze or create tokens. This is normal for company-issued tokens like USDC."
- Unknown data is never green; it renders "We couldn't check this."
- Watchlist ≤ 10 tokens. My wallet auto-checks only the 10 largest holdings by USD value.
- No template demo screens (sign memo, send SOL, airdrop) in the shipped UI.
- TypeScript `strict: true` everywhere. Touch targets ≥ 44 px. Text contrast ≥ 4.5:1.
- Commits: conventional prefix, one short line, no body, no co-author line (e.g. `feat(shared): add verdict engine`).

## Review Focus

- A token that exists but has **no pools yet / not indexed** → report shows token header and "couldn't check" liquidity/age, never a crash or "not found" (test in Task 3).
- **One upstream call fails or times out** (429/5xx/6 s) → report still returns, `partial` names the section, affected checks are `unknown` (test in Task 3).
- **Shared text with noise**: several addresses, URLs with `?ref=` params, `solana:` URIs, trailing punctuation → the right candidate is picked (tests in Task 1).
- **Judge path**: fresh install, empty Fake Wallet, notifications denied, airplane mode → every screen still usable with a clear message (manual checklist in Task 10).
- **Extreme numbers**: price `1e-9`, reserve `null`, pct `"71.234"` strings, ages in seconds → formatted sensibly (tests in Task 2).

---

## File Structure

```
package.json                 workspaces: shared, worker, app; scripts: test, typecheck, lint
tsconfig.base.json           strict settings shared by all packages
.gitignore                   node_modules, .env*, .dev.vars, android/, *.apk, .expo
shared/src/types.ts          XrayReport, Check, Verdict, Snapshot, AlertEvent, Candidate
shared/src/parse.ts          extractCandidates / isSolanaAddress
shared/src/thresholds.ts     all numeric thresholds
shared/src/verdict.ts        evaluate()
shared/src/format.ts         formatUsd / formatPct / formatAge / plural
shared/src/watch.ts          diffSnapshots()
shared/src/index.ts          re-exports
worker/src/cg.ts             CoinGecko client (pro / keyless switch, timeout)
worker/src/aggregate.ts      buildReport(), buildSnapshots(), fetchPrices()
worker/src/http.ts           router, validation, errors, rate limit, cache
worker/src/index.ts          fetch handler entry
worker/wrangler.toml, worker/.dev.vars.example
worker/test/fixtures/*.json  recorded real responses
app/                         expo-kit-wallet template, then:
app/src/theme/               tokens.ts, fonts.ts, components (Button, Card, StatusChip, Screen)
app/src/api/client.ts        typed Worker client
app/src/features/xray/       ResultScreen, ScanningView, CheckRow, VerdictHero, useReport
app/src/features/input/      HomeScreen, ScanScreen, useIncomingShare, recent.ts
app/src/features/watch/      WatchlistScreen, store.ts, task.ts, notify.ts
app/src/features/wallet/     WalletScreen, holdings.ts, useSignIn
app/src/features/onboarding/ OnboardingScreen
README.md, docs/demo-script.md
```

---

### Task 1: Repo scaffold + input parsing (`shared/parse`)

**Files:** Create root `package.json`, `tsconfig.base.json`, `.gitignore`, `shared/package.json` (`@xray/shared`, `"main": "src/index.ts"`, vitest), `shared/tsconfig.json`, `shared/src/types.ts` (Candidate only for now), `shared/src/parse.ts`, `shared/src/index.ts`, `shared/test/parse.test.ts`. `git init` at `d:\Work\Superteam`.

**Interfaces — Produces:**
- `type Candidate = { address: string; hint: 'token' | 'pool' | 'unknown'; source: 'raw' | 'url' | 'solana-uri' }`
- `isSolanaAddress(s: string): boolean` — regex `^[1-9A-HJ-NP-Za-km-z]{32,44}$`
- `extractCandidates(input: string): Candidate[]` — ordered, de-duplicated, max 5

- [ ] **Step 1: Write failing tests** in `shared/test/parse.test.ts`:
  - `'7xKpR2mVd8YwqN3sLf6TzHc4JbG1aEu5oXy9QmW'` → `[{address: same, hint:'unknown', source:'raw'}]`
  - `'solana:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v?amount=1'` → address `EPjF…Dt1v`, source `'solana-uri'`
  - `https://dexscreener.com/solana/<pool>` and `https://www.geckoterminal.com/solana/pools/<pool>` → hint `'pool'`
  - `https://pump.fun/coin/<mint>?ref=abc`, `https://birdeye.so/token/<mint>?chain=solana`, `https://solscan.io/token/<mint>`, `https://jup.ag/swap/SOL-<mint>` → hint `'token'`
  - `'Look at <mint>!! also <mint2>.'` → two candidates in order, trailing punctuation stripped
  - `'hello world'`, `''`, a 0OIl-containing 40-char string → `[]`
- [ ] **Step 2:** `npm test -w shared` → FAIL (module not found).
- [ ] **Step 3:** Implement `parse.ts`: URL patterns first (per-host path rules above), then `solana:` URIs, then bare base58 tokens split on whitespace/punctuation.
- [ ] **Step 4:** `npm test -w shared` → PASS; `npx tsc -p shared --noEmit` → no errors.
- [ ] **Step 5:** Commit `feat(shared): parse token addresses from text, links and solana URIs`.

### Task 2: Verdict engine, formatting, watch diff (`shared`)

**Files:** Modify `shared/src/types.ts`; create `thresholds.ts`, `verdict.ts`, `format.ts`, `watch.ts`; tests `shared/test/{verdict,format,watch}.test.ts`.

**Interfaces — Produces:**
```ts
type Status = 'red' | 'yellow' | 'green' | 'unknown';
type CheckId = 'mint'|'freeze'|'honeypot'|'liquidity'|'age'|'holders'|'dev'|'selling'|'locked'|'trust'|'community';
interface TxWindow { buys: number; sells: number }
interface XrayReport {
  address: string; resolvedFrom: 'token' | 'pool'; fetchedAt: string; partial: string[];
  token: { name: string; symbol: string; imageUrl: string|null; priceUsd: number|null; change24hPct: number|null; coingeckoCoinId: string|null };
  security: { mintAuthority: string|null; freezeAuthority: string|null; isHoneypot: boolean|'unknown'|null; gtScore: number|null; gtVerified: boolean|null; developerHoldingPct: number|null; top10Pct: number|null; holdersCount: number|null };
  liquidity: { totalReserveUsd: number|null; oldestPoolCreatedAt: string|null; poolCount: number;
    topPool: { address: string; dex: string|null; reserveUsd: number|null; lockedLiquidityPct: number|null; h1: TxWindow|null; h24: TxWindow|null } | null };
  community: { susReports: number|null };
}
interface Check { id: CheckId; status: Status; title: string; sentence: string; value: string }
interface Verdict { reds: number; yellows: number; unknowns: number; headline: string; subline: string; checks: Check[] }
evaluate(report: XrayReport, now: Date): Verdict
interface Snapshot { address: string; symbol: string; priceUsd: number|null; totalReserveUsd: number|null; reds: number; at: string }
interface AlertEvent { address: string; kind: 'liquidity_drop'|'price_drop'|'new_red_flag'; title: string; body: string }
diffSnapshots(prev: Snapshot, next: Snapshot): AlertEvent | null
formatUsd(n: number|null): string; formatPct(n: number|null): string; formatAge(iso: string|null, now: Date): string; plural(n: number, word: string): string
```
Thresholds (`thresholds.ts`, exact): liquidity red `< 10_000`, yellow `< 50_000`; age red `< 24 h`, yellow `< 7 d`; top10 red `> 50`, yellow `> 30`; dev red `> 10`, yellow `> 3`; selling ratio red `> 3`, yellow `> 1.5`; locked yellow `< 50`; trust red `< 30`, yellow `< 60`; community yellow `> 0`; issuer gt min `80`; alert liquidity drop `0.30`, price drop `0.30`; "major pool" reserve `≥ 1_000`; selling uses h1 unless `buys+sells < 20`, then h24.

- [ ] **Step 1: Failing tests** (`verdict.test.ts`), each building a report from a `baseReport()` factory with all-green values:
  - all green → `headline 'No red flags found'`, reds 0.
  - `mintAuthority: 'some-key'` → mint `red`; with `coingeckoCoinId:'usd-coin', gtVerified:true` → `yellow` and sentence equals the exact issuer copy; with coin id but `gtScore 79, gtVerified false` → `red`.
  - `mintAuthority: null` → `unknown`, sentence `"We couldn't check this."`, not counted green.
  - liquidity 9_999 → red, 49_999 → yellow, null → unknown; age 23 h → red, 6 d → yellow; top10 51 → red; selling h1 `{buys:100,sells:301}` → red; h1 `{buys:5,sells:10}` falls back to h24.
  - headline: 3 reds → `'3 red flags'`; 1 → `'1 red flag'`; 0 reds 2 yellows → `'2 things to watch'`.
  - `format.test.ts`: `formatUsd(1e-9)` → `'<$0.000001'`; `formatUsd(6200)` → `'$6,200'`; `formatUsd(612_000_000)` → `'$612M'`; `formatUsd(null)` → `'—'`; `formatAge` 45 s → `'just now'`, 3 h → `'3 hours'`, 400 d → `'1 year'`.
  - `watch.test.ts`: reserve 6200→2230 → `liquidity_drop`; price −35 % → `price_drop`; reds 2→3 → `new_red_flag`; reserve −10 % → `null`; null→number → `null`.
- [ ] **Step 2:** `npm test -w shared` → FAIL.
- [ ] **Step 3:** Implement `evaluate` (one pure function per check in `verdict.ts`, ordered as the Global Constraints titles), `format.ts`, `watch.ts`. Sentences: plain English, ≤ 120 chars, include the number (spec §5 examples are the tone).
- [ ] **Step 4:** `npm test -w shared` → PASS; typecheck clean.
- [ ] **Step 5:** Commit `feat(shared): add verdict engine, formatting and watch diff`.

### Task 3: Worker data layer (`cg.ts`, `aggregate.ts`)

**Files:** Create `worker/package.json` (wrangler, vitest, `@xray/shared`), `worker/tsconfig.json`, `worker/src/cg.ts`, `worker/src/aggregate.ts`, `worker/test/aggregate.test.ts`, `worker/test/fixtures/` (recorded).

**Interfaces — Consumes:** `XrayReport`, `Snapshot`, `evaluate` from Task 2. **Produces:**
```ts
interface Env { CG_API_KEY?: string; CG_BASE_URL?: string; RL?: RateLimit }
cgGet(env: Env, onchainPath: string, init?: { timeoutMs?: number }): Promise<unknown>   // onchainPath starts with '/onchain/...'
buildReport(env: Env, address: string, now: Date): Promise<XrayReport | null>         // null = not found as token or pool
buildSnapshots(env: Env, addresses: string[], now: Date): Promise<Snapshot[]>
fetchPrices(env: Env, addresses: string[]): Promise<Record<string, number|null>>
```
`cgGet`: with `CG_API_KEY` → `https://pro-api.coingecko.com/api/v3` + path, header `x-cg-pro-api-key`; without → keyless `https://api.geckoterminal.com/api/v2` + path minus the `/onchain` prefix. Timeout 6000 ms via `AbortSignal.timeout`. Throws `UpstreamError{status}` on non-2xx. If the Pro call answers 401, or an error code 10005 (key expired after 31 Dec, or endpoint not on plan), retry once on keyless and report `source:'keyless'` from then on for that request.

Endpoints used: `/onchain/networks/solana/tokens/{a}/info`, `/tokens/{a}/pools?include=dex`, `/pools/{p}?include_volume_breakdown=true`, `/pools/{p}?include=base_token` (pool resolution), `/onchain/simple/networks/solana/token_price/{csv}?include_24hr_price_change=true&include_total_reserve_in_usd=true`, and `/onchain/networks/solana/tokens/{a}` (name/symbol/price when `info` lacks them).

- [ ] **Step 1:** Record fixtures from the keyless API for BONK (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`) and USDC (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`): `info`, `pools`, top `pool` detail, token, simple price; plus one pool address response. Save under `worker/test/fixtures/`. Note in the task report any field the keyless API lacks vs the Pro docs (spec §6 unverified assumption).
- [ ] **Step 2: Failing tests** with `vi.stubGlobal('fetch', fixtureRouter)`:
  - BONK → `resolvedFrom 'token'`, `security.mintAuthority`/`freezeAuthority` populated, `liquidity.totalReserveUsd > 0`, `topPool.h1` numbers.
  - Given a pool address → `resolvedFrom 'pool'`, `address` = base token mint.
  - Unknown address (404 on both) → `null`.
  - Pools call returns 500 → report returned, `partial` contains `'pools'`, `liquidity.totalReserveUsd === null`.
  - Token with empty pools array → report returned, `poolCount 0`, `topPool null`.
  - With `CG_API_KEY` set → requested URL host `pro-api.coingecko.com` and header present; without → `api.geckoterminal.com`, no key header.
  - With `CG_API_KEY` set but Pro answers 401 → same request retried on `api.geckoterminal.com` and the report still builds.
  - `buildSnapshots` → one simple-price call for all addresses; `reds` computed via `evaluate`.
- [ ] **Step 3:** `npm test -w worker` → FAIL.
- [ ] **Step 4:** Implement with `Promise.allSettled` fan-out (info ∥ pools, then top-pool detail); parse numeric strings with one helper `num(x): number|null`.
- [ ] **Step 5:** `npm test -w worker` → PASS. Commit `feat(worker): fetch and aggregate CoinGecko onchain data into one report`.

### Task 4: Worker HTTP layer, hardening, deploy

**Files:** Create `worker/src/http.ts`, `worker/src/index.ts`, `worker/wrangler.toml`, `worker/.dev.vars.example`; test `worker/test/http.test.ts`.

**Interfaces — Consumes:** Task 3. **Produces (HTTP contract used by the app):**
- `GET /health` → `200 {ok:true, source:'pro'|'keyless'}`
- `GET /v1/xray/:address` → `200 XrayReport` · `400 {error:'invalid_address'}` · `404 {error:'not_found'}` · `429 {error:'rate_limited'}` · `502 {error:'upstream'}`
- `POST /v1/snapshots` body `{addresses: string[]}` (1–10, all valid) → `200 {snapshots: Snapshot[]}`
- `POST /v1/prices` body `{addresses: string[]}` (1–100) → `200 {prices: Record<string, number|null>}`
- Everything else → `404 {error:'not_found'}`; non-JSON or oversize body (> 8 KB) → `400`.

Hardening: Workers Rate Limiting binding `RL` (60 req / 60 s keyed by `cf-connecting-ip`); responses carry no `Access-Control-Allow-Origin`; cache GET xray in `caches.default` 60 s and per-token snapshot data 900 s (cache behind a small `CacheLike` interface so tests use a Map); never log addresses together with IPs; `content-type: application/json; charset=utf-8` on all responses.

- [ ] **Step 1: Failing tests** (`http.test.ts`, calling the exported `handle(req, env, deps)` with stub aggregate + Map cache + fake limiter): each status above; second identical xray request served from cache (aggregate called once); limiter denial → 429; 11 addresses → 400; `OPTIONS` and `Origin: https://evil.example` → no CORS header present.
- [ ] **Step 2:** `npm test -w worker` → FAIL. **Step 3:** implement. **Step 4:** PASS + `npx wrangler deploy --dry-run` succeeds.
- [ ] **Step 5 (needs owner):** owner has a Cloudflare account → `npx wrangler login` (owner clicks Allow) → `npx wrangler deploy`. Verify `curl https://<worker>/health` → `{"ok":true,"source":"keyless"}` and `curl https://<worker>/v1/xray/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` returns JSON with `token.symbol` "USDC". When the CoinGecko email arrives the **owner** runs `npx wrangler secret put CG_API_KEY` in their own terminal; then `/health` shows `source:'pro'`.
- [ ] **Step 6:** Commit `feat(worker): add hardened HTTP routes with cache and rate limit`.

### Task 5: App scaffold, design system, shell, wallet sign-in on device

**Files:** `app/` from `npx solana-mobile@latest create` (template `expo-kit-wallet`, npm). Then create `app/src/theme/{tokens.ts,fonts.ts}`, `app/src/theme/components/{Screen,Button,Card,StatusChip,Text}.tsx`; replace the template's navigation with three tabs (Check, Watchlist, My wallet) + stack routes `result/[address]`, `scan`, `onboarding`; delete demo screens; set `app.json` name "Token X-ray", slug `token-xray`, Android package `com.chsidev.tokenxray`, dark UI.

**Interfaces — Produces:** `tokens` (colours, spacing 4-pt scale, radii, type scale, motion durations) matching the prototype palette; `<Screen>`, `<Button variant="primary|secondary|ghost">`, `<Card>`, `<StatusChip status>` (icon + word, never colour alone); `useAuth()` from the template's wallet-ui provider exposing `account`, `signIn()`, `disconnect()`.

- [ ] **Step 1:** Scaffold; `npx solana-mobile@latest doctor` → all green (JDK 17, Android SDK, adb sees the owner's phone).
- [ ] **Step 2:** `npx expo run:android` on the owner's phone (USB debugging on) → template app opens. Install Fake Wallet (latest `fakewallet` APK from github.com/solana-mobile/mobile-wallet-adapter releases) with `adb install`.
- [ ] **Step 3:** Strip demo screens, add theme + shell + fonts (Space Grotesk, Inter, JetBrains Mono via `@expo-google-fonts/*`). Cluster set to mainnet-beta with `EXPO_PUBLIC_SOLANA_RPC_URL`.
- [ ] **Step 4:** On device: My wallet tab → Connect → Fake Wallet → Sign In With Solana → account shown. `npx tsc --noEmit` in `app` → clean.
- [ ] **Step 5:** Commit `feat(app): scaffold from expo-kit-wallet with design system and tab shell`.

### Task 6: X-ray result flow (paste → report)

**Files:** `app/src/api/client.ts`, `app/src/features/xray/{useReport.ts,ResultScreen.tsx,ScanningView.tsx,VerdictHero.tsx,CheckRow.tsx}`, `app/src/features/input/HomeScreen.tsx` (paste field + button), `app/.env.example` (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SOLANA_RPC_URL`).

**Interfaces — Consumes:** Task 4 HTTP contract; `evaluate`, `format*`, `extractCandidates` from shared. **Produces:**
- `getReport(address: string, signal?: AbortSignal): Promise<XrayReport>`; `postSnapshots(addresses: string[]): Promise<Snapshot[]>`; `postPrices(addresses: string[]): Promise<Record<string, number|null>>`; errors as `ApiError{kind:'invalid'|'not_found'|'rate_limited'|'upstream'|'offline'}`.
- Route `result/[address]` renders from `useReport(address)` (react-query, 60 s stale).

- [ ] **Step 1:** Paste a mint on Home → navigate to result; ScanningView (≥ 900 ms scan-line animation, reanimated) while loading.
- [ ] **Step 2:** ResultScreen: token header (logo/initials, name, symbol, short address with copy, price, 24 h change) → VerdictHero (headline, subline, "From public on-chain data. Not financial advice.") → CheckRows (tap to expand value) → Watch button (wired in Task 8) → attribution link.
- [ ] **Step 3:** Error states, one each: invalid input (inline under field), not found, rate limited (retry in N s), upstream (retry), offline. `partial` non-empty → small banner "Some data was unavailable."
- [ ] **Step 4:** On device: USDC shows 2 yellow issuer checks and no reds; BONK renders; a fresh pump.fun token renders red flags; airplane mode shows the offline state. `npx tsc --noEmit` clean.
- [ ] **Step 5:** Commit `feat(app): show the X-ray report with verdict, checks and error states`.

### Task 7: Entry points — share sheet, QR scan, recent checks

**Files:** `app/src/features/input/{useIncomingShare.ts,ScanScreen.tsx,recent.ts}`; `app.json` plugins `expo-share-intent` (text/*), `expo-camera` (camera permission copy: "Token X-ray uses the camera only to read token QR codes.").

**Interfaces — Produces:** `useIncomingShare(onCandidates: (c: Candidate[]) => void)`; `recent.add(entry)`, `recent.list(): Promise<RecentEntry[]>` (max 20, AsyncStorage key `xray.recent.v1`, `RecentEntry {address, symbol, name, reds, yellows, at}`).

- [ ] **Step 1:** Share text from another app → app opens straight on that token's result; several candidates → bottom sheet to pick; none → toast "No Solana token address found in what you shared."
- [ ] **Step 2:** Scan screen with `CameraView` (QR only), permission-denied state with "Open settings"; scanned value goes through `extractCandidates`.
- [ ] **Step 3:** Home shows recent checks (newest first) with StatusChips; tapping opens the cached result.
- [ ] **Step 4:** On device: share from a messaging app, scan a QR shown on the PC screen, revisit from recents. Commit `feat(app): open checks from the share sheet, QR codes and recents`.

### Task 8: Watchlist, background checks, notifications

**Files:** `app/src/features/watch/{store.ts,task.ts,notify.ts,WatchlistScreen.tsx}`; register task at app start.

**Interfaces — Consumes:** `postSnapshots`, `diffSnapshots`. **Produces:** `watch.add/remove/list/has` (AsyncStorage `xray.watch.v1`, ≤ 10, last `Snapshot` per token); `runWatchCheck(): Promise<AlertEvent[]>` (shared by the background task and the hidden "Check now" button); task name `xray-watch`, minimum interval 15 min.

- [ ] **Step 1:** Watch button on ResultScreen toggles; 11th add → message "You can watch up to 10 tokens."
- [ ] **Step 2:** `runWatchCheck` fetches snapshots, diffs against stored, stores new, fires one local notification per event; tapping a notification deep-links to `result/[address]`.
- [ ] **Step 3:** Notifications denied → Watchlist shows "Turn on notifications to get alerts" with a button to settings; watching still records snapshots.
- [ ] **Step 4:** Long-press the Watchlist title → "Check now" (demo trigger). On device: watch a token, edit its stored snapshot reserve ×3 via the dev menu helper, run Check now → notification appears → opens result. Commit `feat(app): watch tokens and alert on liquidity, price and new red flags`.

### Task 9: My wallet — sign-in gate, holdings, top-10 X-ray

**Files:** `app/src/features/wallet/{holdings.ts,WalletScreen.tsx}`.

**Interfaces — Produces:** `getHoldings(rpcUrl: string, owner: string): Promise<{mint: string; uiAmount: number}[]>` (`getTokenAccountsByOwner` jsonParsed for both SPL Token and Token-2022 programs, amount > 0); ranking = `uiAmount × price` from `postPrices`; top 10 → `postSnapshots`; rows sorted reds desc, then value desc.

- [ ] **Step 1:** Signed out → explainer card + Connect (SIWS). Signed in → address chip, Seeker badge/.skr when the template detects them, summary hero ("2 of your tokens have red flags" / "No red flags in your top tokens").
- [ ] **Step 2:** Empty wallet → empty state + "Check any wallet address" field (reuses `getHoldings` without sign-in, labelled "Viewing").
- [ ] **Step 3:** RPC failure / rate limit → error state with retry.
- [ ] **Step 4:** On device: Fake Wallet sign-in → empty state; check a public wallet address → populated list; tap row → result. Commit `feat(app): check the tokens in a connected or entered wallet`.

### Task 10: Onboarding, polish and judge-path audit

**Files:** `app/src/features/onboarding/OnboardingScreen.tsx` (2 steps, skippable, shown once), app icon + splash in the radiograph style, accessibility labels across screens.

- [ ] **Step 1:** Onboarding: what it does → optional connect; stored flag `xray.onboarded.v1`.
- [ ] **Step 2:** Motion pass: scan animation, verdict count-up, list entrance (reanimated, ≤ 300 ms, respects reduce-motion).
- [ ] **Step 3: Judge-path checklist on a fresh emulator (Android Studio AVD) and on the phone after `pm clear`:** install release APK → onboarding → paste USDC → result → watch → Watchlist → My wallet connect with Fake Wallet → empty state → check-any-address → deny notifications → airplane mode on every tab. Every step usable, no crash, no blank screen. Fix and re-run until clean.
- [ ] **Step 4:** Commit `feat(app): add onboarding and polish motion, icons and accessibility`.

### Task 11: Security and quality gate

- [ ] **Step 1:** `npm test` (all workspaces) PASS; `npm run typecheck` clean; lint clean.
- [ ] **Step 2:** Secret scan: `git log -p | grep -iE "x-cg-pro-api-key|CG-[A-Za-z0-9]{20,}"` → no key values; `.dev.vars`, `.env` untracked. Extract the release APK (`unzip -p app-release.apk | strings | grep -i "cg-"`) → no key.
- [ ] **Step 3:** Semgrep scan of `worker/` and `app/src` (Semgrep plugin or `semgrep --config auto`) → no high findings, or each fixed/justified in the report. `npm audit --omit=dev` → no high/critical in shipped deps, or justified.
- [ ] **Step 4:** Abuse probes against the deployed Worker: 70 rapid requests → 429s appear; `/v1/xray/../../etc` → 400; 9 KB body → 400; arbitrary path → 404.
- [ ] **Step 5:** Commit `chore: pass security and quality gate`.

### Task 12: Release and submission package

**Files:** `README.md`, `docs/demo-script.md`, `docs/screenshots/*.png`.

- [ ] **Step 1:** Build `npx expo run:android --variant release`; install on phone from the file to confirm; tag `v1.0.0`; GitHub release with `token-xray-v1.0.0.apk`.
- [ ] **Step 2:** README sections (exact headings): "What it does", "Try it (APK)", "How Coingecko API is used", "How Solana Mobile is used", "Run it yourself" (app + worker setup, `.env.example`), "Screenshots" (2–4), "Security", "Built during the hackathon" (all work from 1 Dec 2026).
- [ ] **Step 3:** `docs/demo-script.md`: ≤ 2:45 shot list — share from chat → result → watch → alert → My wallet with Fake Wallet → close on attribution; words to say per shot.
- [ ] **Step 4 (owner):** record, upload unlisted, submit on Earn (repo link, APK release link, video link, short description). Claude prepares the description text.
- [ ] **Step 5:** Commit `docs: add submission README, screenshots and demo script`.
