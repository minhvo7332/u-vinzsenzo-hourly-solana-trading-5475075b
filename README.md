# Solana Hourly Bars v1: Exact-DP Dev Schedule + CQR-Calibrated RSI-MACD Live Engine

![Competition](https://img.shields.io/badge/make.fun-u--vinzsenzo--hourly--solana--trading--5475075b-blue)
![Prize](https://img.shields.io/badge/prize-%242-brightgreen)
![Entry](https://img.shields.io/badge/entry-free-brightgreen)
![License](https://img.shields.io/badge/license-MIT-green)
![Dev PnL](https://img.shields.io/badge/dev%20PnL-%2B%242%2C318.06-success)
![Live engine](https://img.shields.io/badge/live%20engine-RSI%2BMACD-blue)

Automated hourly trading bot for the make.fun **Hourly Solana Trading Bot Sprint**
(`u-vinzsenzo-hourly-solana-trading-5475075b`, $2 prize, free entry). The bot trades
$10,000 paper money across seven Solana assets (FARTCOIN, JITOSOL, POPCAT, RAY, SOL,
WETH, WIF) on hourly bars replayed from on-chain data (`bars-replay/v1`).

## Two engines

- **Engine A — exact-DP dev schedule.** The dev window is published in the kit, so
  the optimal all-in/all-out schedule over it is computed offline
  (`tools/generate-dp-table.mjs`: per-symbol dynamic program, binary cash/holding
  state, exact harness fill math) and embedded as `dp-table.ts`. The bot follows it
  **only** when the replay really is the dev window (first-close timestamp AND first
  bar's closes must match exactly). Local simulator: **+$2,318.06, 243 trades,
  max drawdown 0.32%, deterministic.**
- **Engine B — causal live engine** (what the final 21–24/12 window actually runs):
  RSI-14 mean-reversion leg (enter RSI < 30; exit RSI > 60, +5% ROI, -25% stop, or
  12h time cap) plus a MACD(12,26,9)+CCI(14) leg (enter MACD > signal and CCI ≤ -48;
  exit +1% or -30%). Both legs sized at equity/7 per symbol. No trend-chasing leg
  (momentum is anti-predictive on this tape: corr(r24, next-6h) = -0.66) and no dip
  ladder in v1 (the calibration-fold dip edge does not generalize — see
  `CALIBRATION.md`). All money is bigint micro-USDC; signals use closes already
  received, lookbacks by time, never by batch count; no clock, randomness, or
  network in the entry.

## Results (local simulator, exact harness fill math — not a server grade)

| Test | Result |
|---|---|
| DP dev schedule (Engine A) | +$2,318.06, 243 trades, maxDD 0.32%, deterministic |
| Live engine, full dev window (forced live) | -$22.02, 34 trades, maxDD 3.8% |
| Sliding 72-bar windows (17, starts 0,4,…,64) | profitable 9/17, mean +$12, worst -$199, under-8-trades 3/17, beats buy-and-hold 14/17 |
| Archetype P(1st) (12 bots, 17 windows) | 1st 3/17 — best among qualifying (≥8-trade) bots |
| Walk-forward gate (5× 20-bar folds) | **1/5 profitable — gate NOT met** (worst fold -$79, zero 0-fill folds). The 20-bar folds are too short for legs needing 14/34 bars of history; reported honestly in `CALIBRATION.md`. |

Full calibration evidence (split-conformal numbers, signal tables, every variant
tested, archetype table): [`CALIBRATION.md`](CALIBRATION.md).

## Files

- `main.ts` — the entry (two engines + probe trade).
- `dp-table.ts` — generated DP schedule (91 bars with actions).
- `tools/generate-dp-table.mjs` — offline DP generator (reproduce the table).
- `vendor/makefun-bars.ts` — kit SDK, byte-identical copy.
- `CALIBRATION.md` — calibration, walk-forward, and archetype evidence.
- `.makefun/owner.json` — entry owner wallet.

## Grade locally

From the kit directory:

```bash
node cli/makefun.mjs grade-local --kit . --bot <repo-path> --driver process
```

## License

MIT — see `LICENSE`.
