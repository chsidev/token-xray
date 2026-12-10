# Token X-ray demo script

A screen recording of the app on one Android phone, 2:40 in total. Every shot has a time and the words to say. Say
the words over the shot; the times leave room to finish each line.

| #   | Time        | Shot                                                                                                                                                                                                                                              | Words                                                                                                                                                                                                                                                                                                                       |
| --- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 0:00 – 0:12 | Token X-ray's Check tab.                                                                                                                                                                                                                          | "Thousands of new Solana tokens launch every day, and plenty of them are built to trap whoever trades them. Token X-ray tells you what is wrong with a token, in plain words."                                                                                                                                              |
| 2   | 0:12 – 0:30 | A chat app with a token link in a message. Long-press the message, tap Share, then pick Token X-ray in the share sheet.                                                                                                                           | "A friend sends me a token link. I don't copy any addresses. I just share the link to Token X-ray."                                                                                                                                                                                                                         |
| 3   | 0:30 – 1:05 | The X-ray runs, then the result. Pause on the headline, then scroll slowly through the red flags and the other checks, down to "Not financial advice."                                                                                            | "It runs up to 11 checks on CoinGecko's on-chain data. Can the creator print more, or freeze my tokens? Can I sell it? Is there real liquidity? Each answer has the number behind it and where it came from. This one has red flags I'd want to know about first."                                                          |
| 4   | 1:05 – 1:20 | Tap Watch. On a first run, tap Allow on Android's notification prompt. The "Watching" toast appears.                                                                                                                                              | "If I still want to keep an eye on it, I tap Watch. Android checks my watchlist in the background, and the app alerts me if liquidity or price falls sharply, or a new red flag shows up."                                                                                                                                  |
| 5   | 1:20 – 1:50 | The Watchlist tab. Long-press the "Watchlist" title, tap "Simulate a liquidity drop", then "Check now". The alert drops in. Tap it: the token's X-ray opens.                                                                                      | "I won't wait for a real rug pull, so here's the demo switch. It makes the last check look like it had three times the liquidity. The next check sees the drop and sends a real alert. Tapping it takes me straight back to the token."                                                                                     |
| 6   | 1:50 – 2:25 | The My wallet tab. Tap Connect wallet. Fake Wallet shows Token X-ray's name and icon with "Verification successful". Tap Sign in, and you are back, signed in. Then paste the public wallet address into "Check any wallet address" and check it. | "My wallet signs in with Sign In With Solana over Mobile Wallet Adapter. The wallet confirms the request really comes from Token X-ray, and the app never asks to sign a transaction. This test wallet is empty, so I'll check a public wallet instead. Its 10 most valuable tokens are checked and listed riskiest first." |
| 7   | 2:25 – 2:40 | Scroll to the end of the list and hold on "On-chain data powered by GeckoTerminal".                                                                                                                                                               | "All of this comes from CoinGecko's on-chain data, through our own server, so the API key never ships in the app. That's Token X-ray."                                                                                                                                                                                      |

## What to show

- **The token link (shot 2):** a pump.fun, DexScreener or GeckoTerminal link to a token with red flags, already
  sent in the chat app. Check the token on the day: red flags change as a token ages. On 2026-12-10, ZEUS
  (`78sbodGKFxCesckpZ5vtNqJTYWcJvMnTFtpsKVynJG9E`) had 3 red flags.
- **The public wallet (shot 6):** the Jupiter Perpetuals transfer authority,
  `AVzP2GeRmqGphJsMxWoqjpUifPpCret7LqWhD8NWQK49`. It is a program address that holds many tokens, not a person's
  wallet. On 2026-12-10, 1 of its 10 most valuable tokens had a red flag: $BTC25, at the top of the list.

## Before recording

- [ ] The shot 2 token needs no warm-up. A cold check takes 1 to 2 seconds, which fits inside the scan animation,
      and the Worker's cache is per server instance, so warming it could miss anyway.
- [ ] Warm the shot 6 wallet 2 to 10 minutes before recording: check it once. The Worker keeps its token reports
      for 15 minutes, and the CoinGecko key's per-minute budget recovers in that time. Run no other check in the
      minute before shot 6.
- [ ] Turn on Do Not Disturb, with Token X-ray allowed as an exception, so only its alert can appear.
- [ ] Set the font scale to 1.0: Settings > Display > Font size, the default. With adb:
      `adb shell settings put system font_scale 1.0`.
- [ ] Install Fake Wallet, and make sure Token X-ray is signed out (My wallet shows Connect wallet).
- [ ] Make sure the shot 2 token is not in the watchlist yet. On a fresh install, Watch asks for notifications
      (shot 4). Leave that prompt in, or allow notifications beforehand.
- [ ] Copy the shot 6 wallet address to the clipboard.
- [ ] Charge the phone, turn on Wi-Fi, and close other apps.
