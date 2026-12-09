# Fixtures

Recorded 2026-12-09 from the keyless GeckoTerminal API (`https://api.geckoterminal.com/api/v2/networks/solana`), no API key. Long arrays are cut to the first 3 pools and the token `description` text is removed. Field names and value types are untouched.

| File | Request |
|---|---|
| `bonk-info.json`, `usdc-info.json` | `/tokens/{a}/info` |
| `bonk-pools.json` | `/tokens/{a}/pools?include=dex&include_gt_community_data=true` |
| `usdc-pools.json` | `/tokens/{a}/pools?include=dex` (recorded without the community flag, so no `community_sus_report`) |
| `bonk-pool.json` | `/pools/{top pool}?include_volume_breakdown=true&include_gt_community_data=true` |
| `bonk-pool-resolve.json` | `/pools/{top pool}?include=base_token` |
| `bonk-token.json`, `usdc-token.json` | `/tokens/{a}` |
| `simple-price.json` | `/simple/networks/solana/token_price/{bonk},{usdc}?include_24hr_price_change=true&include_total_reserve_in_usd=true` |

Tokens: BONK `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`, USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`.
