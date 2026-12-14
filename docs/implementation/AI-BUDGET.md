# AI request limits versus money (FND-02)

Two different controls, both enforced before any provider call (`worker/limits.js`, `worker/ai-budget.js`; Node parity in `server.js`):

| Control | Setting | Default | 0 means |
|---|---|---|---|
| Requests per user per hour | `AI_USER_PER_HOUR` | 10 | AI off |
| Requests per site per day | `AI_SITE_PER_DAY` | 200 | AI off |
| **Money** per calendar month (USD) | `AI_MONTHLY_USD_CAP` | unset = not enforced | AI off |
| Prices used for estimates (USD per million tokens) | `AI_PRICE_IN_USD_PER_MTOK`, `AI_PRICE_OUT_USD_PER_MTOK` | 0.40 / 1.60 | |

Request counts only bound spending indirectly. The money cap reserves the worst-case cost of each call first (input characters counted as one token each, plus 300 tokens of instructions, plus the full 700-token output allowance), then corrects the month total from the provider's reported token usage; a provider error returns the whole reservation, a timeout keeps it (it may have been billed). Totals live in `ai_spend` (migration `0011_ai_spend.sql`, additive). Invalid or negative settings fall back to the defaults; `0` is honoured. `/api/status` reports `ai:false` when any limit is 0.

**The default prices are an assumption based on gpt-4.1-mini list prices, not verified from the provider. Check them before relying on the cap.**

## Cost arithmetic and recommendation
- Worst-case request (13,000 input characters): about 6,400 micro-dollars, $0.0064. Typical (2,000 input, 400 output tokens): about $0.0014.
- At the default 200 requests/day: worst case about $1.29/day ($39/month); typical about $0.28/day ($8/month).
- **Recommended monthly cap for today's single-call Golem: $25** (set `AI_MONTHLY_USD_CAP=25`), reviewed after a month of measured usage. Do not enable additional paid AI features (AI-02 and later) until measured per-request cost and a cap for them are approved. A provider-side spending limit in the OpenAI dashboard should be set to the same number as a second, independent stop.

## Verification
`npm run test:worker-ai` runs the real Worker under `wrangler dev --local` with local D1 and a stub provider counting calls: 12 simultaneous requests from one user reach the provider 3 times at a limit of 3; the site limit holds across users; limit 0 refuses and reports AI off; the money cap admits only what fits under concurrency; a provider error returns the reserved money. `npm run test:ai-budget` covers the same logic on a SQLite stand-in plus settings parsing.

## Usage validation (2026-12-14)

Proposed FND-02 fix: only nonnegative safe integer token counts can settle a reservation. Missing, negative, coerced, fractional or out-of-range usage keeps the reservation. A configured cap outside the safe integer range turns the helper off. No default, price, provider, feature flag or approved limit changed. The shared helper passed 18 focused checks against synthetic values; the SQLite regression suite has not yet run on this revision. No real provider called.
