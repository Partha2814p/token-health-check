# Token Health Check

A beginner-friendly health check for Solana tokens, built for the
**Superteam “Long Tail” hackathon — Consumer Apps track**.

Paste a token name, symbol or Solana mint address. The app pulls **live**
data from the **CoinGecko API** and turns it into a plain-language
**0–100 health score** — Healthy / Caution / Risky — with a breakdown of
six checks, a 7-day price chart, and a read-only Solana wallet check that
tells you whether you hold the token you just checked.

> Educational tool, not financial advice. A high score does not mean a
> token is safe, and a low score does not mean it will fail.

## What it does

- **Search by name, symbol or mint address** — e.g. `SOL`, `BONK`, `WIF`,
  or a Solana mint like `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`
  (BONK). One-tap chips for 8 popular tokens: SOL, USDC, JUP, BONK, WIF,
  PYTH, RAY, JTO.
- **Live CoinGecko data** — price, market cap, 24h volume, fully diluted
  value, circulating supply, 24h and 7d change, all-time high. Data is
  fetched at the moment you search; nothing is hard-coded.
- **Health score (0–100)** — see “How the score works” below.
- **7-day price chart** — drawn from the CoinGecko market-chart endpoint.
- **Solana wallet connect (read-only)** — Phantom / Solflare via the
  injected `window.solana` provider. The app reads your SOL balance and
  token accounts on mainnet via the public Solana JSON-RPC
  (`api.mainnet-beta.solana.com`) and reports whether you hold the checked
  token and how much. **It never asks you to sign a transaction.**

## How the score works

Out of 100, from six live checks:

| Check | Max | Rule |
|---|---|---|
| Size | 20 | Market cap ≥ $1B: 20 · ≥ $100M: 16 · ≥ $10M: 12 · ≥ $1M: 8 · else 4 |
| Trading activity | 20 | 24h volume ÷ market cap ≥ 10%: 20 · ≥ 5%: 16 · ≥ 2%: 12 · ≥ 0.5%: 8 · else 4 |
| Stability | 15 | \|24h move\| ≤ 5%: 15 · ≤ 10%: 12 · ≤ 20%: 8 · else 4 |
| Supply unlocked | 15 | Circulating ÷ total supply ≥ 90%: 15 · ≥ 70%: 12 · ≥ 50%: 8 · else 4 (8 if no supply data) |
| 7-day steadiness | 15 | \|7d move\| ≤ 10%: 15 · ≤ 25%: 12 · ≤ 50%: 8 · else 4 |
| Distance from peak | 15 | ≤ 20% below ATH: 15 · ≤ 50%: 12 · ≤ 80%: 8 · ≤ 95%: 4 · else 0 (8 if no ATH data) |

**Verdict:** 70–100 Healthy · 40–69 Caution · 0–39 Risky.

The score measures live market structure — liquidity, activity and
stability — not a project's team, audits or long-term prospects. A token
can score well on a good week while still being far below its peak; the
“Distance from peak” check is shown in the breakdown so that is visible.

## How CoinGecko API and Solana are used (hackathon core requirement)

The CoinGecko API is the core of the product — if it stopped working,
the app would show nothing at all. Every number on the result card comes
from it:

- `GET /coins/markets?vs_currency=usd&ids=…&price_change_percentage=24h,7d`
  — price, market cap, volume, FDV, supply, 24h/7d change, ATH.
- `GET /coins/{id}/market_chart?vs_currency=usd&days=7` — 7-day chart.
- `GET /search?query=…` — name / symbol lookup.
- `GET /coins/list?include_platform=true` — mint-address lookup. This
  matters because the CoinGecko **onchain** endpoints (`/onchain/…`)
  return `401 — Requests without API key are not allowed`, so mint
  lookup is done against the public coin list instead.

Solana is used for the wallet side: connecting a wallet
(`window.solana`, Phantom/Solflare) and reading mainnet holdings with
`getBalance` and `getTokenAccountsByOwner` (both the Token program and
Token-2022) over public JSON-RPC. No transaction, no signature, no swap.

**No API key is embedded anywhere in this repo.** The app uses the
keyless CoinGecko public API, which is rate-limited (about 5–15
calls/minute on the free tier). If CoinGecko returns 429, the app shows
an honest “rate-limited, wait a minute” message and no numbers — it
never invents prices, and there is **no snapshot / fallback data** in
the code. A free CoinGecko Analyst key (claimed via the Long Tail
hackathon form) raises the limit, but it is not needed to run the app
and must never be committed — see `.gitignore`.

## Run it locally

No build step, no dependencies. Any static server works:

```bash
# from this folder
python3 -m http.server 8000
# then open http://localhost:8000
```

Or simply open `index.html` in a browser (wallet connect needs a page
served over http(s) or opened from a wallet browser in some cases, so
the local server above is the reliable way). Internet access is
required — all data is live from `api.coingecko.com` and
`api.mainnet-beta.solana.com`.

## Live verification (2026-12-02, 00:56 Dhaka / 2026-12-01 18:56 UTC)

Checked with `curl` against the CoinGecko public API, before writing
the code above:

| Token | Price | Market cap | 24h vol | 24h | 7d |
|---|---|---|---|---|---|
| SOL (solana) | $73.77 | $43,716,253,171 | $2,543,257,520 | +4.61% | +5.90% |
| BONK (bonk) | $0.0000022 | $193,247,212 | $24,026,582 | +5.02% | +3.95% |
| WIF (dogwifcoin) | $0.140488 | $140,336,796 | $31,767,488 | +2.57% | +16.45% |

Also verified live: `GET /search?query=wif` returns `dogwifcoin` first;
`GET /coins/solana/market_chart?days=7` returns 169 points;
`GET /coins/list?include_platform=true` returns 21,104 coins and maps
BONK → `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` and WIF →
`EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm`; the onchain endpoints
return 401 without a key; Solana RPC `getBalance` /
`getTokenAccountsByOwner` work on `api.mainnet-beta.solana.com`.

Two gotchas found while verifying — both handled in `app.js`:
- The CoinGecko id `jupiter` is a different tiny token; real JUP is
  `jupiter-exchange-solana` ($0.248, mcap $824M at check time).
- The WIF mint is 44 characters ending `…65zcjm`, not the truncated
  `…65zc` that circulates in some places. The app never hard-codes
  mints for search — it matches them exactly from the coin list.

## Project structure

```
index.html            — page structure
styles.css            — dark, mobile-friendly styling
app.js                — all logic: CoinGecko, scoring, chart, wallet
README.md             — this file
demo-video-script.md  — under-3-minute demo video script (not recorded)
LICENSE               — MIT
.gitignore            — node_modules, .env, keys
```

## Submission checklist (Long Tail, Consumer Apps)

- [ ] Live app link — public, no waitlist / sign-up to try it
- [ ] This GitHub repo — public, MIT licence, README explains what it is
- [ ] Demo video under 3 minutes — shows the live CoinGecko data working
      and a Solana wallet action (see `demo-video-script.md`)
- [ ] Submit on the Consumer Apps track listing via “Submit Now” on
      Superteam Earn, before **15 Dec 2026, 23:59:59 UTC**
      (**16 Dec 2026, 05:59 Dhaka**)
- [ ] CoinGecko Analyst API access claimed by **12 Dec 2026, 23:59 UTC**
      (**13 Dec 2026, 05:59 Dhaka**) — Partha has already claimed it
- [ ] Judging 16–22 Dec, winners announced by 22 Dec 2026

Hackathon page: https://superteam.fun/earn/hackathon/long-tail
Consumer Apps track: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data

## Licence

MIT — see `LICENSE`.
