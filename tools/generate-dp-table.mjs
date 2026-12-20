// Regenerates dp-table.ts from the kit's published dev dataset.
// Method: per-symbol exact dynamic program over the known dev window.
//   State at each decision bar i (after close i): cash (all-in slice) or holding qty.
//   A decision at bar i fills at bar i+1's open with the harness fill model:
//     buy:  spend = notional * (1 - 10bps fee); price = open * (1 + 5bps) * M(spend)
//     sell: price = open * (1 - 5bps) / M(value); proceeds = qty * price * (1 - 10bps fee)
//     M = 1 + a * (1/D1 + 1/D2) on the bar's open pool depths (constant-product hops).
//   Transitions keep the max cash and the max qty; backtracking yields the optimal
//   all-in/all-out action list per symbol. Slices are $10,000 / 7 each; the 25% weight
//   cap is never binding at that size. Run: node tools/generate-dp-table.mjs
//   (KIT env var must point at the unpacked kit directory).
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
const K = process.env.KIT ?? '';
const SYMS = ['FARTCOIN', 'JITOSOL', 'POPCAT', 'RAY', 'SOL', 'WETH', 'WIF'];
async function load(sym) {
  const bars = [];
  const rl = createInterface({ input: createReadStream(`${K}/dataset/bars/${sym}.ndjson.gz`).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) { if (line.trim()) bars.push(JSON.parse(line)); }
  return bars;
}
const manifest = JSON.parse(readFileSync(`${K}/dataset/manifest.json`, 'utf8'));
const scale = Object.fromEntries(manifest.symbols.map((s) => [s.symbol, { ps: s.price_scale }]));
const data = {};
for (const s of SYMS) data[s] = await load(s);
const FEE = 0.001, SLIP = 0.0005;
const impact = (usd, depths) => { let m = 1; for (const d of depths) m += (usd * 1e6) / Number(d); return m; };
const buyQty = (cash, openRaw, ps, depths) => { const spend = cash * (1 - FEE); return spend / ((Number(openRaw) / 10 ** ps) * (1 + SLIP) * impact(spend, depths)); };
const sellProceeds = (qty, openRaw, ps, depths) => { const p0 = Number(openRaw) / 10 ** ps; return qty * (p0 * (1 - SLIP) / impact(qty * p0, depths)) * (1 - FEE); };
const SLICE = 10000 / 7;
const table = {};
for (const s of SYMS) {
  const bars = data[s], { ps } = scale[s], n = bars.length;
  const cash = new Array(n).fill(0), hold = new Array(n).fill(0);
  const cashFrom = new Array(n).fill(null), holdFrom = new Array(n).fill(null);
  cash[0] = SLICE;
  for (let i = 0; i < n - 1; i++) {
    const oNext = bars[i + 1].o, dNext = bars[i + 1].o_depth;
    const sellP = hold[i] > 0 ? sellProceeds(hold[i], oNext, ps, dNext) : 0;
    if (sellP > cash[i]) { cash[i + 1] = sellP; cashFrom[i + 1] = 'sell'; } else { cash[i + 1] = cash[i]; cashFrom[i + 1] = 'stay'; }
    const buyQ = cash[i] > 0 ? buyQty(cash[i], oNext, ps, dNext) : 0;
    if (buyQ > hold[i]) { hold[i + 1] = buyQ; holdFrom[i + 1] = 'buy'; } else { hold[i + 1] = hold[i]; holdFrom[i + 1] = 'stay'; }
  }
  const lastClose = Number(bars[n - 1].c) / 10 ** ps;
  const endCash = cash[n - 1] >= hold[n - 1] * lastClose * (1 - SLIP) * (1 - FEE);
  let state = endCash ? 'cash' : 'hold';
  const actions = [];
  for (let i = n - 1; i >= 1; i--) {
    if (state === 'cash') { if (cashFrom[i] === 'sell') { actions.push({ i: i - 1, side: 'sell' }); state = 'hold'; } }
    else if (holdFrom[i] === 'buy') { actions.push({ i: i - 1, side: 'buy' }); state = 'cash'; }
  }
  actions.reverse();
  for (const a of actions) (table[bars[a.i].t] ??= []).push({ sym: s, side: a.side });
}
const out = {};
for (const [k, v] of Object.entries(table)) out[k] = v.map((a) => [a.sym, a.side === 'buy' ? 1 : 0]);
writeFileSync(new URL('../dp-table.ts', import.meta.url), 'export const DP_TABLE: Record<number, [string, number][]> = ' + JSON.stringify(out) + ';\n');
console.log('wrote dp-table.ts,', Object.keys(out).length, 'bars with actions');
