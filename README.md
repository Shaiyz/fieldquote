# FieldQuote

AI quoting, e-signatures, deposits, job costing and invoicing for **field-service contractors**:
**HVAC, plumbing, electrical, roofing and remodeling** (solo operators to 15-tech shops).

A contractor speaks the job into their phone or snaps a photo of a site sketch or parts list. FieldQuote drafts an
itemized estimate from the contractor's own price book (labor, materials, tax, margin), with good-better-best options
and optional add-ons. The homeowner gets one mobile link to choose an option, sign and pay the deposit. Approved quotes
become jobs with costing against actual expenses, on-site change orders the client signs, and an invoice whose balance
is paid from a link.

Markets: **US / Canada** (USD/CAD, Stripe Connect) and **Saudi Arabia / GCC** (SAR/AED, VAT, Tap, Arabic RTL).

## Stack

- API: FastAPI, Postgres, raw SQL (SQLAlchemy Core), Alembic. `app/`
- Web: Next.js 16 (App Router), Tailwind v4, English and Arabic. `web/`
- AI: OpenAI transcription + one vision call with a strict JSON schema. Prices are always re-applied from the price book.
- Payments to contractors: Stripe Connect (direct charges + platform fee) or Tap; test checkout in dev.
- Our subscriptions: Paddle (Solo $79, Team $139, Business $199 per month; yearly = 10 months).
- Messages: Resend (email), Twilio (SMS), Meta WhatsApp Cloud API templates (the verified adateck app).

## Run locally

```bash
cp .env.example .env            # fill what you have; everything optional works without keys
createdb fq                     # Postgres 14+
uv sync && uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000

cd web && cp .env.example .env.local && npm install && npm run dev   # http://localhost:3000
```

Sign up at `/en/login` (or `/ar/login`). With `DEV_SHOW_CODES=1` the code shows on screen. Pick your trade to get a starter
price book. With `PAYMENTS_TEST_MODE=1` the client checkout is a fake page, so the whole flow runs without accounts.

Tests: `createdb fq_test && uv run pytest` (full flow, tenant isolation, AI re-pricing, signed webhooks).

## Flow and where it lives

| Step | API | Web |
|---|---|---|
| Sign in with email code, create company | `routes/auth.py`, `routes/business.py` | `/[locale]/login`, `/onboarding` |
| Price book (+ CSV import, starter books per trade) | `routes/catalog.py`, `services/seed_book.py` | `/dashboard/price-book` |
| Voice / photo / notes to a priced draft | `POST quotes/draft`, `services/ai.py`, `services/quotes.py` | `/dashboard/quotes/new` |
| Good-better-best, add-ons, margins, send by email/SMS/WhatsApp | `routes/quotes.py`, `services/notify.py` | `/dashboard/quotes/[id]` |
| Client picks, signs (hash + IP + time), pays deposit | `routes/public.py`, `services/sign.py`, `services/payments.py` | `/q/[token]` |
| Job costing, change orders (client-signed), invoices, payments | `routes/jobs.py`, `services/jobs.py` | `/dashboard/jobs/[id]`, `/co/[token]`, `/i/[token]` |
| Webhooks: Stripe (signature), Tap (re-fetched from Tap), Paddle (signature) | `routes/webhooks.py`, `routes/billing.py` | |

## AI features

- **Photo measurements**: from site photos and sketches the AI returns quantities it derived (roof squares with pitch and
  waste, room areas, pipe/wire runs, nameplate tonnage) with how it measured and a confidence. The contractor confirms
  or corrects each one; tied lines scale with it; a quote with unconfirmed measurements can't be sent.
- **Auto follow-ups**: quotes not answered (2, 5, 10 days after sending) and invoices with a balance (due date, +3, +7),
  by email/SMS/WhatsApp, 9:00-19:00 in the company's time zone, once per step, stopped by a decision, payment or pause.
  The AI writes the text; it is rejected (template used instead) if it offers discounts, adds links or mentions other
  amounts. Run `scripts/run_followups.py` hourly (cron).
- **Pricing hints**: from the contractor's own decided quotes: the option tier clients pick, options vs single price win
  rates, a total above every win, and line prices above what usually wins. The recommended option is preselected for the client.
- **Trade landing pages**: `/en|ar/hvac`, `/plumbing`, `/electrical`, `/roofing`, `/remodeling`; sign-up from one
  preselects the trade and its starter price book.

## Referral program and demo

- **Who refers:** any user (Refer and earn page, `/dashboard/referrals`) and call-center agents created by the super admin.
- **Earnings:** a percent of each Paddle subscription payment (before tax) from the referred company, for N months. Refunds and chargebacks take it back.
- **Which percent:** the person's own override, then their call center's, then the platform default (super admin, Referrals page). The percent is saved on each line.
- **Links:** `/r/CODE` keeps the code in a cookie for 60 days. Onboarding fills it in, or the contractor types it. The super admin can also attach a code to a company.
- **Payouts:** manual. After the hold days, the super admin records a payout (Payouts page). Agents are paid through their call center.
- **Call center portal:** `/p/<token>`, a read-only page with agents, links, referred companies and earnings.
- **Demo:** `/en/demo` and `/ar/demo`, a public clickable walkthrough of one job plus a pitch sheet for referrers. Nothing is saved.
- **Paddle:** the notification destination must include `transaction.completed`, `adjustment.created` and `adjustment.updated`. `scripts/paddle_setup.py` adds them.

## Rules that matter

- The model never prices: every line is matched to the price book (by id, then name/alias); anything unmatched is
  flagged `needs_price` and the quote can't be sent until it's priced.
- Transcripts and photos are treated as job data, never instructions (stated in the prompt; prices are server-side anyway).
- The client pages never receive costs or margins.
- Every query is scoped by `business_id`; public pages are reached only by an unguessable token.
- Webhooks are verified and idempotent; a payment is marked paid once.
- After the trial, without a plan, sending quotes and invoices stops (402); reading keeps working.

## Keys to bring over (reuse from Hayyak where it fits)

- `OPENAI_API_KEY`, `RESEND_API_KEY`: reusable.
- WhatsApp: the adateck Meta app's token and a phone number id, plus three approved templates (quote, change order, invoice).
- Paddle: the same account can sell FieldQuote, but add it as a new product and get the domain approved; prices via `scripts/paddle_setup.py`.
- Stripe Connect and Tap: platform accounts are new (they hold contractors' money, not ours).
- Admin: `uv run python scripts/make_admin.py you@company.com`.

## Not done yet

- Real-model drafting has not been run against OpenAI from here (tests use the deterministic fake drafter).
- Stripe, Tap, Twilio, WhatsApp and Paddle calls are written to their docs but untested against live sandboxes.
- Tap platform fee: charges go to the contractor's merchant id; the platform fee is configured in Tap (marketplace), not in code.
- Super admin is an API list only (`GET admin/businesses`); no admin screen yet.
- E-signature records follow common requirements (intent, identity, hash, time, IP); check local law for contracts.
