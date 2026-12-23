# Oversold Pullback with Breadth Gate

[![make.fun](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/achields/hourly-solana-pullback-bot-20261223/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/achields/hourly-solana-pullback-bot-20261223/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)

Entry for the Make.fun bounty "Hourly Solana Trading Bot
Challenge (Dec 22)": https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04

Paper trading only; no real funds are traded.

## Strategy

Buy the washout, but only when the tape allows it. A name
qualifies when its seven-hour RSI is below 28 and turning back
up, its day trend is not deeply negative, its last six hours
are not a collapse, and at least half the universe closed up
on the hour. That breadth gate is what keeps the bot in cash
through a falling market instead of catching every falling
knife. Positions are a fifth of equity, at most four at once,
ranked by how washed out they are.

Exits are mechanical and checked every bar: RSI back above 62,
five percent up, three percent down, or twenty-four bars held,
whichever comes first. A small late probe trade keeps the
entry above the eight-trade guardrail if the filters stayed
strict. Lookbacks stay within a day so the bot works with no
warm-up, and it is fully deterministic: same bars in,
same orders out, byte for byte.

## How it runs

`main.ts` is the entrypoint (Node 22, erasable TypeScript); it
imports the kit shim from `vendor/makefun-bars.ts` and replies
once per bar batch. The kit's `grade-local` replays the dev
window against it.

## License

MIT \u2014 see `LICENSE`.
