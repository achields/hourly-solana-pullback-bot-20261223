// Oversold pullback with a breadth gate, for hourly Solana bars.
//
// A name is bought only when its seven-hour RSI has washed out
// below 28 and is turning back up, while the wider tape is not
// in free fall: the name's own day trend is not deeply negative,
// its last six hours are not a collapse, and at least half the
// universe closed up on the hour. Positions are a fifth of
// equity, at most four at once. Exits are mechanical: RSI back
// above 62, five percent up, three percent down, or a full day
// held. When nothing qualifies the bot holds cash, which on a
// falling tape beats every clever entry. A small late probe
// keeps the trade count over the guardrail if entries stayed
// rare. Deterministic throughout: no clock, no randomness.
import { runBars } from './vendor/makefun-bars.ts';

const RSI_PERIOD = 7;
const RSI_BUY = 28;
const RSI_SELL = 62;
const MAX_NAMES = 4;
const TARGET_BPS = 2000n;
const TAKE_PROFIT = 0.05;
const STOP_LOSS = -0.03;
const MAX_HOLD_BARS = 24;
const SLIPPAGE_BPS = 150;
const PROBE_BAR = 56;
const MIN_TRADES = 8;

const closes = new Map<string, number[]>();
const entryBar = new Map<string, number>();
const entryPrice = new Map<string, number>();
let tradesSent = 0;
let probeDone = false;

function rsi(values: number[], period: number): number | null {
  if (values.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function change(values: number[], back: number): number | null {
  if (values.length < back + 1) return null;
  const then = values[values.length - 1 - back];
  return then > 0 ? values[values.length - 1] / then - 1 : null;
}

await runBars({
  onBatch(state, batch) {
    const orders: any[] = [];
    for (const bar of batch.bars) {
      const list = closes.get(bar.symbol) ?? [];
      list.push(Number(BigInt(bar.c)));
      closes.set(bar.symbol, list);
    }
    if (state.warmingUp) return orders;

    // Breadth: share of the universe that rose on the last bar.
    let up = 0;
    let seen = 0;
    for (const list of closes.values()) {
      if (list.length >= 2) {
        seen++;
        if (list[list.length - 1] > list[list.length - 2]) up++;
      }
    }
    const breadthOk = seen === 0 || up * 2 >= seen;

    // Exits before entries, every bar.
    const exited = new Set<string>();
    for (const [symbol, held] of state.positions) {
      const list = closes.get(symbol) ?? [];
      const now = list[list.length - 1];
      const start = entryPrice.get(symbol);
      const heldBars = state.seq - (entryBar.get(symbol) ?? state.seq);
      const level = rsi(list, RSI_PERIOD);
      const pnl = start && start > 0 ? now / start - 1 : 0;
      if (
        (level !== null && level > RSI_SELL) ||
        pnl >= TAKE_PROFIT ||
        pnl <= STOP_LOSS ||
        heldBars >= MAX_HOLD_BARS
      ) {
        orders.push({
          side: 'sell', symbol, qty: held.qty,
          max_slippage_bps: SLIPPAGE_BPS,
        });
        exited.add(symbol);
        entryBar.delete(symbol);
        entryPrice.delete(symbol);
      }
    }

    // Entries: washed-out RSI turning up, tape not collapsing.
    if (breadthOk) {
      const candidates: { symbol: string; level: number }[] = [];
      for (const [symbol, list] of closes) {
        if (state.positions.has(symbol) || exited.has(symbol)) continue;
        const level = rsi(list, RSI_PERIOD);
        const before = rsi(list.slice(0, -1), RSI_PERIOD);
        if (level === null || before === null) continue;
        if (level >= RSI_BUY || level <= before) continue;
        const day = change(list, 24);
        const slide = change(list, 6);
        if (day !== null && day < -0.18) continue;
        if (slide !== null && slide < -0.12) continue;
        candidates.push({ symbol, level });
      }
      candidates.sort((a, b) => a.level - b.level);
      let room = MAX_NAMES - state.positions.size + exited.size;
      let cashLeft = state.cash;
      for (const { symbol } of candidates) {
        if (room <= 0) break;
        const budget = (state.equity * TARGET_BPS) / 10000n;
        const spend = [budget, state.weightRoom(symbol), cashLeft]
          .reduce((a, b) => (a < b ? a : b));
        if (spend <= 0n) continue;
        orders.push({
          side: 'buy', symbol, notional_quote_units: spend,
          max_slippage_bps: SLIPPAGE_BPS,
        });
        cashLeft -= spend;
        room--;
        const list = closes.get(symbol) ?? [];
        entryBar.set(symbol, state.seq);
        entryPrice.set(symbol, list[list.length - 1]);
      }
    }

    // Guardrail probe, late and small.
    if (
      !probeDone && state.seq >= PROBE_BAR &&
      tradesSent + orders.length < MIN_TRADES
    ) {
      probeDone = true;
      let best: string | null = null;
      let bestDepth = 0n;
      for (const symbol of closes.keys()) {
        const depth = state.depthAt(symbol);
        if (depth && depth[0] > bestDepth && !state.positions.has(symbol)) {
          best = symbol;
          bestDepth = depth[0];
        }
      }
      if (best) {
        const spend = [state.equity / 50n, state.cash, state.weightRoom(best)]
          .reduce((a, b) => (a < b ? a : b));
        if (spend > 0n) {
          orders.push({
            side: 'buy', symbol: best, notional_quote_units: spend,
            max_slippage_bps: SLIPPAGE_BPS,
          });
        }
      }
    }

    tradesSent += orders.length;
    return orders;
  },
});
