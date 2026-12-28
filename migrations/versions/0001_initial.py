"""Initial schema: companies and team, clients, price book, quotes with good-better-best options and add-ons,
signatures, payments (deposits, balances, change orders), jobs with costing, change orders, invoices, messages.

Revision ID: 0001_initial
Revises:
"""
from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE businesses (
        id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name               text NOT NULL,
        trade              text NOT NULL DEFAULT 'hvac'
                           CHECK (trade IN ('hvac','plumbing','electrical','roofing','remodeling','other')),
        country            text NOT NULL DEFAULT 'US',
        currency           text NOT NULL DEFAULT 'USD',
        locale             text NOT NULL DEFAULT 'en' CHECK (locale IN ('en','ar')),
        tax_rate           numeric(6,3) NOT NULL DEFAULT 0,      -- percent, on taxable lines
        default_margin_pct numeric(6,2) NOT NULL DEFAULT 35,     -- markup on cost when an item has no fixed price
        labor_rate         numeric(10,2) NOT NULL DEFAULT 95,    -- per hour
        deposit_pct        numeric(5,2) NOT NULL DEFAULT 30,
        quote_valid_days   int NOT NULL DEFAULT 30,
        phone              text,
        email              text,
        address            text,
        license_no         text,
        logo_path          text,
        terms              text,                                  -- printed on quotes and invoices
        bank_details       text,                                  -- shown when a client pays by transfer
        payment_provider   text NOT NULL DEFAULT 'none' CHECK (payment_provider IN ('none','stripe','tap','manual')),
        stripe_account_id  text UNIQUE,
        stripe_charges_enabled boolean NOT NULL DEFAULT false,
        tap_merchant_id    text,
        plan               text NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial','solo','team','business')),
        plan_status        text NOT NULL DEFAULT 'trialing' CHECK (plan_status IN ('trialing','active','past_due','canceled')),
        trial_ends_at      timestamptz,
        current_period_end timestamptz,
        paddle_customer_id     text UNIQUE,
        paddle_subscription_id text UNIQUE,
        paddle_status          text,
        paddle_synced_at       timestamptz,
        created_at         timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE users (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid REFERENCES businesses(id) ON DELETE CASCADE,
        email       text NOT NULL UNIQUE,
        name        text,
        phone       text,
        role        text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','tech','super_admin')),
        created_at  timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE login_codes (
        email      text PRIMARY KEY,
        code_hash  text NOT NULL,
        expires_at timestamptz NOT NULL,
        attempts   int NOT NULL DEFAULT 0
    );

    CREATE TABLE sessions (
        token_hash text PRIMARY KEY,
        user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE counters (
        business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        kind        text NOT NULL,
        next        int NOT NULL,
        PRIMARY KEY (business_id, kind)
    );

    CREATE TABLE clients (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        name        text NOT NULL,
        email       text,
        phone       text,
        address     text,
        notes       text,
        created_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX clients_business ON clients (business_id, name);

    CREATE TABLE price_items (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        name        text NOT NULL,
        category    text,
        kind        text NOT NULL DEFAULT 'material' CHECK (kind IN ('material','labor','equipment','fee')),
        unit        text NOT NULL DEFAULT 'ea',
        unit_cost   numeric(12,2) NOT NULL DEFAULT 0,
        unit_price  numeric(12,2),                     -- fixed price; empty = cost + the company's margin
        sku         text,
        aliases     text[] NOT NULL DEFAULT '{}',     -- other names techs say ("condenser", "AC unit")
        taxable     boolean NOT NULL DEFAULT true,
        active      boolean NOT NULL DEFAULT true,
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX price_items_business ON price_items (business_id, active);

    CREATE TABLE quotes (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        number        int NOT NULL,
        client_id     uuid REFERENCES clients(id) ON DELETE SET NULL,
        title         text NOT NULL DEFAULT 'New quote',
        scope         text,                                   -- summary shown to the client
        status        text NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft','sent','viewed','approved','declined','expired')),
        source        text NOT NULL DEFAULT 'manual' CHECK (source IN ('voice','photo','text','manual')),
        transcript    text,
        ai_notes      jsonb NOT NULL DEFAULT '[]',            -- assumptions / questions the AI raised
        currency      text NOT NULL,
        tax_rate      numeric(6,3) NOT NULL,
        deposit_pct   numeric(5,2) NOT NULL,
        valid_until   date,
        public_token  text NOT NULL UNIQUE,
        selected_option_id uuid,
        approved_at   timestamptz,
        declined_at   timestamptz,
        decline_reason text,
        sent_at       timestamptz,
        viewed_at     timestamptz,
        created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now(),
        UNIQUE (business_id, number)
    );
    CREATE INDEX quotes_business ON quotes (business_id, created_at DESC);

    CREATE TABLE quote_options (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        quote_id    uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
        tier        text NOT NULL DEFAULT 'single' CHECK (tier IN ('good','better','best','single')),
        name        text NOT NULL,
        description text,
        sort        int NOT NULL DEFAULT 0
    );

    CREATE TABLE quote_lines (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        quote_id      uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
        option_id     uuid REFERENCES quote_options(id) ON DELETE CASCADE,   -- null on an add-on
        price_item_id uuid REFERENCES price_items(id) ON DELETE SET NULL,
        kind          text NOT NULL DEFAULT 'material' CHECK (kind IN ('material','labor','equipment','fee')),
        name          text NOT NULL,
        description   text,
        qty           numeric(12,2) NOT NULL DEFAULT 1,
        unit          text NOT NULL DEFAULT 'ea',
        unit_cost     numeric(12,2) NOT NULL DEFAULT 0,
        unit_price    numeric(12,2) NOT NULL DEFAULT 0,
        taxable       boolean NOT NULL DEFAULT true,
        is_addon      boolean NOT NULL DEFAULT false,
        addon_selected boolean NOT NULL DEFAULT false,     -- the client's choice on the approval page
        needs_price   boolean NOT NULL DEFAULT false,      -- not in the price book: the AI's estimate, to check
        sort          int NOT NULL DEFAULT 0
    );
    CREATE INDEX quote_lines_quote ON quote_lines (quote_id, sort);

    CREATE TABLE quote_files (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        quote_id    uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
        kind        text NOT NULL CHECK (kind IN ('audio','photo')),
        path        text NOT NULL,
        mime        text,
        created_at  timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE signatures (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        doc_kind      text NOT NULL CHECK (doc_kind IN ('quote','change_order')),
        doc_id        uuid NOT NULL,
        signer_name   text NOT NULL,
        signer_email  text,
        image_png     text,                 -- data URL of the drawn signature
        ip            text,
        user_agent    text,
        document_hash text NOT NULL,        -- sha256 of exactly what was shown and signed
        snapshot      jsonb NOT NULL,
        signed_at     timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE jobs (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        number      int NOT NULL,
        quote_id    uuid NOT NULL UNIQUE REFERENCES quotes(id) ON DELETE CASCADE,
        client_id   uuid REFERENCES clients(id) ON DELETE SET NULL,
        title       text NOT NULL,
        status      text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','in_progress','completed','cancelled')),
        scheduled_for date,
        quoted_total numeric(12,2) NOT NULL,     -- the approved option + add-ons, with tax
        quoted_cost  numeric(12,2) NOT NULL,     -- what the approved lines were expected to cost us
        created_at  timestamptz NOT NULL DEFAULT now(),
        completed_at timestamptz,
        UNIQUE (business_id, number)
    );

    CREATE TABLE job_expenses (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        job_id      uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        kind        text NOT NULL DEFAULT 'material' CHECK (kind IN ('material','labor','subcontract','equipment','other')),
        description text NOT NULL,
        amount      numeric(12,2) NOT NULL,
        hours       numeric(8,2),
        receipt_path text,
        spent_on    date NOT NULL DEFAULT current_date,
        created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
        created_at  timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE change_orders (
        id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        job_id       uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        number       int NOT NULL,
        title        text NOT NULL,
        reason       text,
        status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','approved','declined')),
        public_token text NOT NULL UNIQUE,
        lines        jsonb NOT NULL DEFAULT '[]',   -- [{name, qty, unit, unit_price, unit_cost, kind, taxable}] (negative qty = removed)
        approved_at  timestamptz,
        created_at   timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE invoices (
        id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        number       int NOT NULL,
        job_id       uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        client_id    uuid REFERENCES clients(id) ON DELETE SET NULL,
        status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','partially_paid','paid','void')),
        currency     text NOT NULL,
        lines        jsonb NOT NULL,
        subtotal     numeric(12,2) NOT NULL,
        tax          numeric(12,2) NOT NULL,
        total        numeric(12,2) NOT NULL,
        public_token text NOT NULL UNIQUE,
        due_date     date,
        issued_at    timestamptz NOT NULL DEFAULT now(),
        UNIQUE (business_id, number)
    );

    CREATE TABLE payments (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        purpose       text NOT NULL CHECK (purpose IN ('deposit','balance','change_order')),
        quote_id      uuid REFERENCES quotes(id) ON DELETE SET NULL,
        job_id        uuid REFERENCES jobs(id) ON DELETE SET NULL,
        invoice_id    uuid REFERENCES invoices(id) ON DELETE SET NULL,
        change_order_id uuid REFERENCES change_orders(id) ON DELETE SET NULL,
        provider      text NOT NULL CHECK (provider IN ('stripe','tap','bank_transfer','cash','check','test')),
        provider_ref  text UNIQUE,
        amount        numeric(12,2) NOT NULL,
        currency      text NOT NULL,
        platform_fee  numeric(12,2) NOT NULL DEFAULT 0,
        status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled','refunded')),
        checkout_url  text,
        note          text,
        created_at    timestamptz NOT NULL DEFAULT now(),
        paid_at       timestamptz
    );
    CREATE INDEX payments_business ON payments (business_id, created_at DESC);

    CREATE TABLE messages (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid REFERENCES businesses(id) ON DELETE CASCADE,
        channel     text NOT NULL CHECK (channel IN ('email','sms','whatsapp')),
        recipient   text NOT NULL,
        kind        text NOT NULL,
        ref_id      uuid,
        status      text NOT NULL,               -- sent | skipped (not configured) | failed
        error       text,
        created_at  timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE webhook_events (
        provider    text NOT NULL,
        event_id    text NOT NULL,
        event_type  text,
        outcome     text,
        received_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (provider, event_id)
    );

    CREATE TABLE activity (
        id          bigserial PRIMARY KEY,
        business_id uuid REFERENCES businesses(id) ON DELETE CASCADE,
        user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
        action      text NOT NULL,
        ref_id      uuid,
        details     jsonb NOT NULL DEFAULT '{}',
        at          timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX activity_business ON activity (business_id, at DESC);
    """)


def downgrade():
    op.execute("""DROP TABLE activity, webhook_events, messages, payments, invoices, change_orders, job_expenses, jobs,
                  signatures, quote_files, quote_lines, quote_options, quotes, price_items, clients, counters, sessions,
                  login_codes, users, businesses CASCADE;""")
