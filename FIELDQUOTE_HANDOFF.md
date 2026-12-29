# FieldQuote: handoff notes

Written 29 Dec 2026 for the next Claude session. Read this first, then `README.md`.

## What FieldQuote is

An AI quoting and invoicing SaaS for **field-service contractors in 5 trades: HVAC, plumbing, electrical, roofing and remodeling**.

- A tech records a voice note or types notes, adds photos, and AI drafts an itemized estimate priced from the company's own price book.
- Good, better and best options, plus add-ons.
- The client approves through one link: e-signature, then deposit payment.
- After approval: job, job costing, change orders (signed and paid), invoice, payment.
- Markets: **US/Canada** (USD/CAD, Stripe) and **Saudi Arabia/GCC** (SAR/AED, Tap, Arabic RTL).
- Plans: Solo $79, Team $139, Business $199 a month (yearly too), paid via Paddle. There's a free trial.
- Built for me (Shaiyz) and Ammar. It's a standalone product, separate from Hayyak, but reuses Hayyak's patterns and keys: Resend, Paddle, and the **adateck Meta-verified WhatsApp app**.

## Repo and branches

- GitHub: `github.com/Shaiyz/fieldquote`. On my Mac: `~/practice/fieldquote`.
- `main` (f3ff4b2): the full first version.
- `ai-features` (pushed): adds the 4 AI features below. **Not merged into main yet.** Open a PR and merge after testing.
- `referrals`: ai-features plus the referral program and the public demo. Merge it after ai-features.
- Local change: `web/package-lock.json` was modified by `npm install`. Commit it or drop it.

## Stack

- Backend:
  - FastAPI with raw SQL (SQLAlchemy Core), Postgres, Alembic, `uv`, Python 3.12.
  - Code in `app/`: `routes/`, `services/`, `config.py`, `db.py`.
- Login: an email code. Session cookie `fq_session`, tokens stored sha256-hashed.
  - With `DEV_SHOW_CODES=1`, the code shows on screen.
- Multi-tenant: every query is scoped by `business_id`. Numbering is per business: Q-1001, J-1001, INV-1001.
- Web: Next.js 16 App Router and Tailwind v4 in `web/`.
  - Locales `en` and `ar` (RTL) under `app/[locale]`.
  - Client pages `/q`, `/co`, `/i` and `/pay/test` live in the `(public)` group.
  - The web calls the API through the proxy route `/api/app/[...path]`, which forwards to `BACKEND_API_URL/api/v1`.
- PDFs: fpdf2 with DejaVu fonts and Arabic shaping (uharfbuzz).
- Colours: navy #1f3a5f, accent #e8611a.

## Done

**Version 1 (main)**

- Signup and onboarding: pick a trade and a country (US, CA, SA or AE) to get currency, tax and a **starter price book for that trade**.
- Price book: CRUD, aliases (other names techs use), CSV import. Clients.
- **AI drafting** (`app/services/ai.py`):
  - OpenAI transcribes the audio (`gpt-4o-mini-transcribe`).
  - A vision chat call (`AI_MODEL`, default `gpt-4.1-mini`) returns strict JSON, using per-trade rules.
  - The server **re-prices every line from the price book**. Lines not in the book are flagged `needs_price`, and sending is blocked until they're priced.
  - `AI_PROVIDER=fake` gives a deterministic keyword drafter used in tests.
- Quote editor: options (good, better, best), lines, add-ons, tax, deposit percent, PDF, files. "Preview as client."
- Client approval page: pick an option and add-ons, draw a signature, then pay the deposit.
  - Signatures store a snapshot plus a sha256 `document_hash`, IP, user agent and the PNG.
- Jobs:
  - Expenses with receipts, quoted vs actual cost, and margin.
  - Change orders: sent, signed and paid by the client.
  - Invoices: sent, paid online, or recorded manually (bank transfer, cash or check).
- **Payments to contractors:**
  - Stripe Connect Express, using direct charges plus `application_fee_amount`, with webhook signatures verified.
  - Tap, using the merchant id; the webhook re-fetches the charge to confirm it.
  - A test checkout when `PAYMENTS_TEST_MODE=1`.
- **Subscriptions:** Paddle (`app/routes/billing.py`) with checkout, portal and webhook. After the trial, the API returns 402.
- Notifications: Resend email, Twilio SMS and WhatsApp Cloud templates. Channels that aren't configured are logged as `skipped`, not failed.
- Dashboard: stats, payments, team invites (seats per plan), settings, billing.
- Landing page in EN and AR.

**ai-features branch**

1. **Auto follow-ups** (`services/followups.py`, `scripts/run_followups.py`):
   - Quotes are followed up on days 2, 5 and 10; invoice reminders go out on days 0, 3 and 7.
   - Messages are sent only between 9:00 and 19:00 in the business's timezone, and the AI writes the text.
   - A safety filter blocks discounts, links and amounts that aren't on the document, falling back to templates in EN and AR.
   - Follow-ups can be paused per quote or invoice and configured in Settings.
   - **The hourly cron isn't set up yet.**
2. **Photo measurements:**
   - The AI pulls measurements such as "64 sq ft" and ties lines to them.
   - The tech confirms or edits each value, and tied lines rescale.
   - Sending is blocked until every measurement is confirmed.
3. **Win/loss pricing hints** (`services/hints.py`):
   - Based on past decided quotes, with at least 5 decided.
   - Shows the preferred tier, options vs single win rate, "above every win" or the typical range, and lines priced more than 10% above the median of won quotes.
4. **Trade landing pages:** `/en/hvac`, `/plumbing`, `/electrical`, `/roofing` and `/remodeling`, plus AR. Signing up from one preselects that trade.

**referrals branch** (based on ai-features)

5. **Referral program**:
   - Users get a code and link (`/r/CODE`) on the Refer and earn page.
   - They earn a percent of each referred company's Paddle subscription payments, for N months.
   - Super admin pages: Referrals, Call centers, Payouts and Companies.
     - Referrals: the default percent, months and hold days, and an override per user or agent.
     - Call centers: each has its own percent for all its agents, plus agents with custom codes and a read-only partner portal `/p/<token>`.
     - Payouts: manual, recorded by the super admin.
     - Companies: attach a referral code to a company that signed up by phone.
   - Percent precedence: the person's own, then the call center's, then the default.
   - Refunds create negative lines. Agents are paid through their call center.
6. **Public demo** at `/en/demo` and `/ar/demo`:
   - Clickable walkthrough of one HVAC job, from voice note to paid invoice.
   - Ends with a pitch sheet for referrers: who to call, what to say, objections, pricing and an earnings calculator.

Migrations: `0001_initial`, `0002_ai_features`, `0003_referrals`.

Checks on ai-features:

- pytest: 21 passed on the referrals branch (17 on ai-features).
- tsc clean; eslint 0 errors.
- `next build` succeeded with 38 pages.
- A Playwright end-to-end run of the full flow passed.

## Current status

- Local database was being set up. Fix used:

  ```
  psql postgres -c "CREATE ROLE fq WITH LOGIN PASSWORD 'fq' CREATEDB;"
  psql postgres -c "ALTER DATABASE fq OWNER TO fq;"
  psql fq -c "ALTER SCHEMA public OWNER TO fq;"
  uv run alembic upgrade head     # should reach 0002_ai_features
  ```

  If you get a `pgcrypto` permission error, run `psql fq -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;"` once.
- Next step: run it locally and test with a real `OPENAI_API_KEY`.

## Missing (to reach launch)

1. **Real-key testing:**
   - OpenAI: drafting from voice and photos, measurements, follow-up text.
   - Stripe Connect test mode, Tap sandbox and Paddle sandbox (run `scripts/paddle_setup.py` to create the plans).
   - Twilio, and Resend with a verified domain.
2. **WhatsApp templates** on the adateck app: quote, change order, invoice, `followup_quote` and `followup_invoice`. They need Meta approval.
3. **Hosting:**
   - API, web and Postgres on a host such as Render, Fly or Railway.
   - Storage on S3 instead of the local `STORAGE_DIR`.
   - A domain.
   - An **hourly cron** for `run_followups.py`.
4. A **super admin screen** in the web app (the API has `admin/businesses`; `scripts/make_admin.py` sets a user's role).
5. **Legal pages:** terms, privacy, refund policy (Paddle requires them). A **name and trademark check** for "FieldQuote".
6. **Next.js security upgrade:** Next 16.4.3 printed an upgrade notice. I haven't run it; it's my call.
7. Later ideas:
   - **Contractor-side WhatsApp bot**: today contractors create quotes in the app, and WhatsApp is only for sending to customers. Idea: the tech sends a voice note or photos to the FieldQuote WhatsApp number and gets back a draft link to review and send (adateck app).
   - QuickBooks or Xero sync.
   - Financing offers.
   - A tech mobile app (PWA) with offline voice.
   - Scheduling and calendar.
   - Review requests after a paid invoice.
   - Multi-location support.
8. My own rating of the app at version 1: 6.5/10. The AI features were added to raise it. Biggest gaps now: real-world testing, hosting, and integrations.

## Environment variables (names only, values in the gitignored `.env`)

| Group | Variables |
|---|---|
| Core | `APP_ENV`, `DATABASE_URL` (default `postgresql+psycopg://fq:fq@localhost:5432/fq`), `SITE_URL`, `API_URL`, `STORAGE_DIR`, `PRODUCT_NAME`, `TRIAL_DAYS`, `DEV_SHOW_CODES` |
| AI | `OPENAI_API_KEY`, `AI_MODEL`, `AI_TRANSCRIBE_MODEL` (`AI_PROVIDER=fake` for tests) |
| Email and SMS | `RESEND_API_KEY`, `EMAIL_FROM`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` |
| WhatsApp (adateck app) | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_TEMPLATE_QUOTE`, `WHATSAPP_TEMPLATE_CHANGE_ORDER`, `WHATSAPP_TEMPLATE_INVOICE` |
| Contractor payments | `PAYMENTS_TEST_MODE`, `PLATFORM_FEE_PCT`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TAP_SECRET_KEY` |
| Subscriptions | `PADDLE_ENV`, `PADDLE_API_KEY`, `PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_{SOLO,TEAM,BUSINESS}_{MONTHLY,YEARLY}` |
| Web (`web/.env.local`) | `BACKEND_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_PLATFORM_FEE_PCT` |

## How to run

```
# Tab 1: API
cd ~/practice/fieldquote
[ -f .env ] || cp .env.example .env
uv sync && uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000     # http://localhost:8000/health

# Tab 2: web
cd ~/practice/fieldquote/web
[ -f .env.local ] || cp .env.example .env.local
npm install && npm run dev                            # http://localhost:3000/en

# Tests
uv run pytest
```

To try it: open `/en/roofing`, sign up (the code shows on screen), go to New quote and type "Roof 2400 sq ft, tear off, 3 pipe boots". Confirm the measurement, add a client and send. Then use Preview as client to sign and pay the deposit with the test checkout.

## Rules

- Never paste keys or `.env` values in chat. Rotate any key that was pasted in an old chat.
- Commit as `-c user.name=Shaiyz -c user.email=shaiyz@vitalchat.com`. I push myself.
- Keep every query scoped by `business_id`. Keep a single Alembic head.
- Style: short, direct answers, no em dashes.
