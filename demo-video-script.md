# Demo video script — Token Health Check (Long Tail, Consumer Apps)

**Target length: 2 minutes 35 seconds (155 s) — under the 3-minute limit.**
**Format:** screen recording, 1920×1080, with voiceover. No face cam needed.
**What the judges must see:** the app running live, real CoinGecko data
loading on screen, and a Solana wallet action (connect + read-only
holdings check). Nothing is pre-recorded or faked — record in one take
against the live site, and if CoinGecko is slow, keep the loading state
in the video; do not cut to a still image.

**Before recording:** open the live app in a clean browser window, have
Phantom (or Solflare) installed and unlocked, and be on a wallet that
holds at least a little SOL or a popular token if possible — if the
wallet holds nothing, the video still works: the app honestly says
“You don’t hold this token”, which is itself a real result. Do not
send any transaction; the wallet action is connect + holdings read only.

| # | Time | On screen | Narration (read aloud) |
|---|---|---|---|
| 1 | 0:00–0:10 (10 s) | Live app homepage, title “Token Health Check”. | “You see a new Solana token everywhere, but is it healthy? I built a tool that answers that in seconds, in plain words.” |
| 2 | 0:10–0:25 (15 s) | Type `BONK` in the search box, press Check health. Loading state visible, then the result card loads. | “Type a name, a symbol, or paste a mint address. Here is Bonk. Every number you are about to see is live from the CoinGecko API, fetched right now.” |
| 3 | 0:25–0:50 (25 s) | Result card: price, market cap, 24-hour volume, fully diluted value, supply, 24h and 7d change. Point at each as it is named. | “Live price, market cap, twenty-four-hour volume, fully diluted value, circulating supply, and the twenty-four-hour and seven-day change. Nothing here is typed in by hand. If CoinGecko stopped working, this page would show nothing at all.” |
| 4 | 0:50–1:15 (25 s) | Score ring and the six-check breakdown: size, trading activity, stability, supply unlocked, 7-day steadiness, distance from peak. | “Then the health score. Zero to one hundred, from six checks: size, trading activity, stability, how much supply is unlocked, seven-day steadiness, and how far the price is from its all-time high. Seventy and up is healthy, forty to sixty-nine is caution, below forty is risky.” |
| 5 | 1:15–1:35 (20 s) | Scroll to the 7-day price chart; it draws from live data. | “And a seven-day price chart, also live from CoinGecko, so you can see the move behind the score instead of just trusting a number.” |
| 6 | 1:35–2:05 (30 s) | **Wallet action.** Click “Connect wallet”, approve in Phantom. Wallet address appears. The “Your holding” box updates: it reads the wallet on Solana mainnet and says whether you hold BONK and how much. | “Now the Solana part. Connect a wallet — Phantom or Solflare. The app reads your balance and token accounts on Solana mainnet and tells you if you hold this token, and how much it is worth at the live price. It is read-only. It never asks you to sign anything, and no transaction is sent.” |
| 7 | 2:05–2:25 (20 s) | Click the WIF chip, then paste a mint address (BONK mint) into search to show mint lookup works. | “One tap checks the popular tokens — here is WIF. And if you only have a contract address, paste the mint and it finds the token from CoinGecko’s own list.” |
| 8 | 2:25–2:35 (10 s) | Back on the homepage. On-screen text: “Token Health Check — Long Tail · Consumer Apps”. | “Token Health Check. Live CoinGecko data, a plain-language score, and your real holdings — built for the Long Tail hackathon, Consumer Apps track.” |

**Total: 155 seconds. Narration: ~290 words, about 112 words per minute.**

## Recording checklist

- [ ] Record the live deployed app, not localhost, so judges see the real link working.
- [ ] Keep the browser DevTools network tab out of frame; keep the URL bar visible at the start so the live link is verifiable.
- [ ] Show the wallet-approval popup on screen — that is the Solana wallet action.
- [ ] Do not edit out a loading spinner or a slow API response; a real load is proof the data is live.
- [ ] Export 1080p, check the final file is under 3:00 before submitting, and keep the file under the Superteam upload limit.
- [ ] Submit the video link together with the live app link and this repo on the Consumer Apps track listing before 15 Dec 2026, 23:59:59 UTC (16 Dec, 05:59 Dhaka).
